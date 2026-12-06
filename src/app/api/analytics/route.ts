import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { db, dbRead } from "@/lib/db";
import { requireUser } from "@/lib/require-user";
import { parseBody } from "@/lib/api-validation";

// Body schema for POST /api/analytics
const createAnalyticsBodySchema = z.object({
  eventType: z.string().trim().min(1, { message: "analytics.eventTypeRequired" }).max(100),
  pageUrl: z.string().max(500).nullish(),
  timeSpent: z.number().finite().nonnegative().nullish(),
  metadata: z.unknown().nullish(),
});

// =====================================================================
// /api/analytics — internal telemetry endpoint
// =====================================================================

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const t = await getTranslations("api.errors");
  try {
    // Parse + validate body (Zod).
    const result = await parseBody(createAnalyticsBodySchema, request, t);
    if (!result.success) return result.response;
    const { eventType, pageUrl, timeSpent, metadata } = result.data;

    // Attribute events to the authenticated user
    const { user, response } = await requireUser();
    if (response) return response;
    if (!user) return NextResponse.json({ error: t("auth.notAuthenticated") }, { status: 401 });
    const userId = user.id;

    const event = await db.analyticsEvent.create({
      data: {
        userId,
        eventType: eventType,
        pageUrl: pageUrl ?? null,
        timeSpent: timeSpent != null ? Math.round(timeSpent) : null,
        metadata:
          metadata !== undefined && metadata !== null
            ? JSON.stringify(metadata).slice(0, 4000)
            : null,
      },
    });

    return NextResponse.json({ id: event.id }, { status: 201 });
  } catch (error) {
    console.error("POST analytics error:", error);
    return NextResponse.json(
      { error: t("analytics.createFailed") },
      { status: 500 },
    );
  }
}

// GET /api/analytics
// Query params:
//   ?from=2024-01-01   — date range start (ISO date string)
//   ?to=2024-12-31     — date range end (ISO date string)
//   ?type=page_view    — filter by event type
//   ?userId=clxxx      — filter by specific user
//   ?pageUrl=budget    — filter by page URL
//   ?projectId=clxxx   — filter by projectId (searches metadata JSON)
//   ?page=1            — page number (1-indexed)
//   ?pageSize=20       — items per page (max 100)
//
// Returns:
//   {
//     entries: AnalyticsEvent[],  // paginated, with user info
//     total: number,
//     page: number,
//     pageSize: number,
//     totalPages: number,
//     projects: Array<{ id, name }>,  // distinct projects from metadata
//     users: Array<{ id, name, email }>,  // users that have logged events
//     pages: string[],  // distinct page URLs seen
//     summary: {
//       totalEvents: number,
//       eventsByType: { [eventType: string]: number },
//       eventsByDay: { [YYYY-MM-DD]: number },   // last 30 days
//       uniqueUsers: number,
//       totalPageViews: number,
//       totalTimeSpent: number,                   // seconds (sum)
//       avgTimePerPage: number,                   // seconds (avg per page_view)
//       topPages: Array<{ pageUrl, views, avgTimeSpent }>,
//       timeByPage: Array<{ pageUrl, totalTime, views, avgTime }>,
//       timeByUser: Array<{ userId, userName, totalTime, views }>,
//       eventsByHour: Record<string, number>,    // hour 0-23 → count (today)
//       topUsersByEvents: Array<{ userId, userName, eventCount, lastActive }>,
//       longestSession: number,                  // max timeSpent single session
//     }
//   }
export async function GET(request: Request) {
  // Auth — analytics summary contains data about ALL users + projects,
  // so it must be gated behind authentication. Previously this endpoint
  // was public, which leaked user e-mails, Google profile images, and
  // project IDs to anyone who knew the URL.
  const { user, response } = await requireUser();
  if (response) return response;
  if (!user) {
    return NextResponse.json({ error: "Not authenticated" }, { status: 401 });
  }

  try {
    const { searchParams } = new URL(request.url);

    // Parse filters
    const fromDate = searchParams.get("from");
    const toDate = searchParams.get("to");
    const typeFilter = searchParams.get("type");
    const userIdFilter = searchParams.get("userId");
    const pageUrlFilter = searchParams.get("pageUrl");
    const projectIdFilter = searchParams.get("projectId");
    const page = Math.max(1, parseInt(searchParams.get("page") || "1", 10));
    const pageSize = Math.min(
      100,
      Math.max(1, parseInt(searchParams.get("pageSize") || "20", 10)),
    );

    // Build where clause
    const where: Prisma.AnalyticsEventWhereInput = {};
    if (typeFilter) where.eventType = typeFilter;
    if (userIdFilter) where.userId = userIdFilter;
    if (pageUrlFilter) where.pageUrl = pageUrlFilter;
    // projectId is stored inside metadata JSON string — substring search.
    if (projectIdFilter) {
      where.metadata = { contains: `"projectId":"${projectIdFilter}"` };
    }
    if (fromDate || toDate) {
      where.createdAt = {};
      if (fromDate) where.createdAt.gte = new Date(fromDate);
      if (toDate) {
        const endOfDay = new Date(toDate);
        endOfDay.setHours(23, 59, 59, 999);
        where.createdAt.lte = endOfDay;
      }
    }

    // The Recent Events table excludes high-volume `page_view` events by
    // default (they drown out meaningful interactions). When no explicit
    // `type` filter is set, we exclude `page_view` from the ENTRIES query
    // AND from the total count so pagination math is correct.
    //
    // Summary stats (topPages, eventsByType, totalTimeSpent, …) still
    // include `page_view` because those aggregations are explicitly
    // about page-view behaviour. The `entriesWhere` below is only used
    // for the paginated entries list + its total count.
    //
    // When the user explicitly selects a `type` filter (including
    // "page_view"), we honor it verbatim — no exclusion is applied.
    const entriesWhere: Prisma.AnalyticsEventWhereInput = { ...where };
    if (!typeFilter) {
      entriesWhere.eventType = { not: "page_view" };
    }

    // Run paginated fetch + total count in parallel.
    // NOTE: entries + total use `entriesWhere` (excludes page_view by
    // default). All summary aggregations below use `where` (full data,
    // including page_view) because page views are part of the analytics
    // summary (topPages, totalTimeSpent, avgTimePerPage, …).
    const [entries, total] = await Promise.all([
      dbRead.analyticsEvent.findMany({
        where: entriesWhere,
        orderBy: { createdAt: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          user: {
            select: { id: true, name: true, email: true, image: true },
          },
        },
      }),
      dbRead.analyticsEvent.count({ where: entriesWhere }),
    ]);

    // === Compute summary (always over the full filtered range, ignoring pagination) ===
    // For eventsByDay, we only care about the last 30 days — extend where with
    // a createdAt gte = now - 30 days (intersected with any user-provided range).
    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);
    const dayWhere: Prisma.AnalyticsEventWhereInput = { ...where };
    dayWhere.createdAt = {
      ...(dayWhere.createdAt as Prisma.DateTimeFilter | undefined),
      gte: thirtyDaysAgo,
    };

    // Aggregate counts grouped by eventType (over full filtered range)
    const groupedByType = await dbRead.analyticsEvent.groupBy({
      by: ["eventType"],
      where,
      _count: { _all: true },
    });

    // Aggregate counts grouped by day for the last 30 days
    // Note: Prisma doesn't have a native "group by day" — we fetch raw createdAt
    // values and bucket them in JS. For typical volumes this is fine.
    const recentEvents = await dbRead.analyticsEvent.findMany({
      where: dayWhere,
      select: { createdAt: true },
    });
    const eventsByDay: Record<string, number> = {};
    for (const ev of recentEvents) {
      const d = new Date(ev.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0",
      )}-${String(d.getDate()).padStart(2, "0")}`;
      eventsByDay[key] = (eventsByDay[key] ?? 0) + 1;
    }
    // Fill in any missing days with 0 for a continuous chart
    const today = new Date();
    for (let i = 29; i >= 0; i--) {
      const d = new Date(today);
      d.setDate(d.getDate() - i);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(
        2,
        "0",
      )}-${String(d.getDate()).padStart(2, "0")}`;
      if (eventsByDay[key] === undefined) eventsByDay[key] = 0;
    }

    // Unique users (over full filtered range) — also gather user info
    const groupedByUser = await dbRead.analyticsEvent.groupBy({
      by: ["userId"],
      where,
      _count: { _all: true },
      _max: { createdAt: true },
    });
    const uniqueUsers = groupedByUser.length;

    // Page-view-specific stats
    const pageViewWhere: Prisma.AnalyticsEventWhereInput = {
      ...where,
      eventType: "page_view",
    };
    const [totalPageViewsAgg, pageViewTimeAgg, longestSessionAgg] =
      await Promise.all([
        dbRead.analyticsEvent.aggregate({
          where: pageViewWhere,
          _count: { _all: true },
        }),
        dbRead.analyticsEvent.aggregate({
          where: { ...pageViewWhere, timeSpent: { not: null } },
          _sum: { timeSpent: true },
        }),
        dbRead.analyticsEvent.aggregate({
          where: { ...pageViewWhere, timeSpent: { not: null } },
          _max: { timeSpent: true },
        }),
      ]);
    const totalPageViews = totalPageViewsAgg._count._all;
    const totalTimeSpent = pageViewTimeAgg._sum.timeSpent ?? 0;
    const longestSession = longestSessionAgg._max.timeSpent ?? 0;
    const avgTimePerPage =
      totalPageViews > 0 ? Math.round(totalTimeSpent / totalPageViews) : 0;

    // Top pages — group by pageUrl (only non-null), get views + avg time spent
    // Also compute timeByPage (with totalTime) and timeByUser.
    //
    // PERFORMANCE: Previously this fetched ALL page_view events into memory
    // and aggregated them in JS. With guest page_view events, this could
    // return thousands of rows, causing the API to be slow or timeout.
    // Now we use SQL GROUP BY to aggregate server-side — returns only a
    // few rows (one per distinct pageUrl / userId) instead of thousands.
    const [pageStatsRows, userTimeStatsRows] = await Promise.all([
      dbRead.analyticsEvent.groupBy({
        by: ["pageUrl"],
        where: { ...pageViewWhere, pageUrl: { not: null } },
        _count: { _all: true },
        _sum: { timeSpent: true },
      }),
      dbRead.analyticsEvent.groupBy({
        by: ["userId"],
        where: pageViewWhere,
        _count: { _all: true },
        _sum: { timeSpent: true },
      }),
    ]);

    // Also need the count of events WITH timeSpent (for avg calculation)
    // — Prisma groupBy doesn't support conditional counts, so we do a
    // separate aggregate for that.
    const pageTimeEntriesAgg = await dbRead.analyticsEvent.groupBy({
      by: ["pageUrl"],
      where: { ...pageViewWhere, pageUrl: { not: null }, timeSpent: { not: null } },
      _count: { _all: true },
    });
    const pageTimeEntriesMap = new Map(
      pageTimeEntriesAgg.map((r) => [r.pageUrl, r._count._all]),
    );

    const topPages = pageStatsRows
      .filter((r) => r.pageUrl !== null)
      .map((r) => {
        const views = r._count._all;
        const totalTime = r._sum.timeSpent ?? 0;
        const timeEntries = pageTimeEntriesMap.get(r.pageUrl) ?? 0;
        return {
          pageUrl: r.pageUrl as string,
          views,
          avgTimeSpent: timeEntries > 0 ? Math.round(totalTime / timeEntries) : 0,
        };
      })
      .sort((a, b) => b.views - a.views)
      .slice(0, 15);

    const timeByPage = pageStatsRows
      .filter((r) => r.pageUrl !== null)
      .map((r) => {
        const views = r._count._all;
        const totalTime = r._sum.timeSpent ?? 0;
        const timeEntries = pageTimeEntriesMap.get(r.pageUrl) ?? 0;
        return {
          pageUrl: r.pageUrl as string,
          totalTime,
          views,
          avgTime: timeEntries > 0 ? Math.round(totalTime / timeEntries) : 0,
        };
      })
      .sort((a, b) => b.totalTime - a.totalTime);

    // Build userTimeStats from the grouped query (no in-memory iteration)
    const userTimeStats = new Map<
      string,
      { views: number; totalTime: number }
    >();
    for (const r of userTimeStatsRows) {
      const key = r.userId ?? "__null__";
      userTimeStats.set(key, {
        views: r._count._all,
        totalTime: r._sum.timeSpent ?? 0,
      });
    }

    // Build eventsByType map
    const eventsByType: Record<string, number> = {};
    for (const row of groupedByType) {
      eventsByType[row.eventType] = row._count._all;
    }

    // === Hourly activity (today only) ===
    const startOfToday = new Date();
    startOfToday.setHours(0, 0, 0, 0);
    const endOfToday = new Date();
    endOfToday.setHours(23, 59, 59, 999);
    const hourWhere: Prisma.AnalyticsEventWhereInput = { ...where };
    hourWhere.createdAt = {
      ...(hourWhere.createdAt as Prisma.DateTimeFilter | undefined),
      gte: startOfToday,
      lte: endOfToday,
    };
    const todayEvents = await dbRead.analyticsEvent.findMany({
      where: hourWhere,
      select: { createdAt: true },
    });
    const eventsByHour: Record<string, number> = {};
    for (let h = 0; h < 24; h++) eventsByHour[String(h)] = 0;
    for (const ev of todayEvents) {
      const h = new Date(ev.createdAt).getHours();
      eventsByHour[String(h)] = (eventsByHour[String(h)] ?? 0) + 1;
    }

    // === Top users by events (over full filtered range) ===
    // We already have groupedByUser — fetch user names.
    // Filter out null userIds (auth events can have null userId).
    const userIds = groupedByUser
      .map((g) => g.userId)
      .filter((id): id is string => id !== null);
    const usersFromDb =
      userIds.length > 0
        ? await dbRead.user.findMany({
            where: { id: { in: userIds } },
            select: { id: true, name: true, email: true, image: true },
          })
        : [];
    const userMap = new Map(usersFromDb.map((u) => [u.id, u]));

    const topUsersByEvents = groupedByUser
      .filter((g): g is typeof g & { userId: string } => g.userId !== null)
      .map((g) => {
        const u = userMap.get(g.userId);
        return {
          userId: g.userId,
          userName: u?.name || u?.email || "Neznámý uživatel",
          email: u?.email ?? null,
          image: u?.image ?? null,
          eventCount: g._count._all,
          lastActive: g._max.createdAt?.toISOString() ?? null,
        };
      })
      .sort((a, b) => b.eventCount - a.eventCount)
      .slice(0, 10);

    // timeByUser — total time per user (page_view events with timeSpent)
    const timeByUser = Array.from(userTimeStats.entries())
      .map(([userId, s]) => {
        const u = userMap.get(userId);
        return {
          userId,
          userName: u?.name || u?.email || "Neznámý uživatel",
          totalTime: s.totalTime,
          views: s.views,
        };
      })
      .sort((a, b) => b.totalTime - a.totalTime)
      .slice(0, 10);

    // === projects array — distinct projectIds parsed from metadata ===
    // PERFORMANCE: Previously used `distinct: ["metadata"]` which returns
    // one row per unique metadata string. With guest events, each event
    // has a unique metadata string (different guestId + page), causing
    // thousands of rows. Now we use a raw SQL query with DISTINCT on the
    // JSON-extracted projectId — returns only a few rows (one per project).
    const projectMetaRows = await dbRead.$queryRaw<{ projectId: string | null }[]>`
      SELECT DISTINCT (metadata::json)->>'projectId' AS "projectId"
      FROM "analytics_events"
      WHERE metadata IS NOT NULL
        AND metadata LIKE '%"projectId"%'
        ${typeFilter ? Prisma.sql`AND "eventType" = ${typeFilter}` : Prisma.sql`AND "eventType" != 'page_view'`}
    `;
    const projectIds = new Set<string>();
    for (const row of projectMetaRows) {
      if (row.projectId && typeof row.projectId === "string") {
        projectIds.add(row.projectId);
      }
    }
    const projectIdList = Array.from(projectIds);
    const projectRows =
      projectIdList.length > 0
        ? await dbRead.project.findMany({
            where: { id: { in: projectIdList } },
            select: { id: true, name: true },
          })
        : [];
    const projectNameMap = new Map(projectRows.map((p) => [p.id, p.name]));
    const projects = projectIdList
      .map((id) => ({ id, name: projectNameMap.get(id) ?? `Projekt ${id.slice(-8)}` }))
      .sort((a, b) => a.name.localeCompare(b.name));

    // === users & pages list (for filter dropdowns) ===
    // Users who have any events (across ALL data — not just filtered range)
    const allUsersWithEvents = await dbRead.analyticsEvent.groupBy({
      by: ["userId"],
      _count: { _all: true },
    });
    const allUserIds = allUsersWithEvents
      .map((g) => g.userId)
      .filter((id): id is string => id !== null);
    const allUsersDb =
      allUserIds.length > 0
        ? await dbRead.user.findMany({
            where: { id: { in: allUserIds } },
            select: { id: true, name: true, email: true },
          })
        : [];
    const users = allUsersDb
      .map((u) => ({ id: u.id, name: u.name, email: u.email }))
      .sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email));

    // Distinct page URLs (across ALL data — for the page filter dropdown)
    const pageUrlRows = await dbRead.analyticsEvent.findMany({
      where: { pageUrl: { not: null } },
      select: { pageUrl: true },
      distinct: ["pageUrl"],
    });
    const pages = pageUrlRows
      .map((r) => r.pageUrl)
      .filter((p): p is string => Boolean(p))
      .sort();

    const response = NextResponse.json({
      entries,
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
      projects,
      users,
      pages,
      summary: {
        totalEvents: total,
        eventsByType,
        eventsByDay,
        uniqueUsers,
        totalPageViews,
        totalTimeSpent,
        avgTimePerPage,
        longestSession,
        topPages,
        timeByPage,
        timeByUser,
        eventsByHour,
        topUsersByEvents,
      },
    });
    // Explicit cache-control headers for browsers that don't fully
    // respect fetch cache: "no-store" (e.g., Opera mobile).
    response.headers.set("Cache-Control", "no-store, no-cache, must-revalidate");
    response.headers.set("Pragma", "no-cache");
    response.headers.set("Expires", "0");
    return response;
  } catch (error) {
    console.error("GET analytics error:", error);
    return NextResponse.json(
      { error: "Failed to fetch analytics" },
      { status: 500 },
    );
  }
}
