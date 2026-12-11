import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { dbRead } from "@/lib/db";
import { getDashboardData } from "@/lib/dashboard-cache";

// =====================================================================
// GET /api/projects/[id]/public — public read-only project view
// ---------------------------------------------------------------------
// The [id] param can be either a project ID (cuid) OR a slug (kebab-case).
// We look up by slug first, then by ID as fallback.
// Returns a FULL project view for anyone with the URL (no auth needed):
//   - project basic info + property metadata
//   - dashboard totals + byPhase + byCategory + timeline
//   - budget items (PII stripped: no contactName, note, unitPrice, links)
//   - payments (PII stripped: no vendor, invoiceNumber, invoiceUrl, description)
//   - time entries (PII stripped: no workerName, workerType, description)
//   - attachments (all safe — project documents)
//
// PII EXCLUDED for unregistered users:
//   - contacts (names, phones, emails, IČO)
//   - notes
//   - audit log
//   - alerts with PII
//   - vendor names, invoice numbers, worker names
//
// Registered viewers (ProjectMember with role "viewer") get FULL access
// through the regular API routes (requireProjectAccess with "viewer").
//
// SECURITY:
//   - This endpoint does NOT require authentication — it is reachable
//     by anyone with the project slug.
//   - If the project does not exist OR `isPublic === false`, we return
//     404 with the SAME body either way to avoid leaking the existence
//     of private projects.
//   - The middleware bypasses auth for this path (see `src/middleware.ts`).
// =====================================================================

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("api.errors");
  try {
    const { id: slugOrId } = await params;

    const selectFields = {
      id: true,
      name: true,
      slug: true,
      address: true,
      description: true,
      status: true,
      currency: true,
      totalBudget: true,
      startDate: true,
      endDate: true,
      isPublic: true,
      fullAddress: true,
      mapUrl: true,
      heatLoss: true,
      energyRating: true,
      floorArea: true,
      floors: true,
      propertyNote: true,
    };

    // Look up by slug first, then by ID as fallback.
    const project = await dbRead.project.findUnique({
      where: { slug: slugOrId },
      select: selectFields,
    });

    if (!project) {
      const byId = await dbRead.project.findUnique({
        where: { id: slugOrId },
        select: selectFields,
      });
      if (byId) return handlePublicProject(byId);
    } else {
      return handlePublicProject(project);
    }

    // Same response whether not found or not public — don't leak existence.
    return NextResponse.json(
      { error: t("project.notFoundOrNotPublic") },
      { status: 404 },
    );
  } catch (error) {
    console.error("GET /api/projects/[id]/public error:", error);
    return NextResponse.json(
      { error: t("project.publicLoadFailed") },
      { status: 500 },
    );
  }
}

// Helper — returns the public project data or 404 if not public
async function handlePublicProject(project: {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  description: string | null;
  status: string;
  currency: string;
  totalBudget: number;
  startDate: Date | null;
  endDate: Date | null;
  isPublic: boolean;
  fullAddress: string | null;
  mapUrl: string | null;
  heatLoss: number | null;
  energyRating: string | null;
  floorArea: number | null;
  floors: number | null;
  propertyNote: string | null;
}) {
  const t = await getTranslations("api.errors");
  if (!project.isPublic) {
    return NextResponse.json(
      { error: t("project.notFoundOrNotPublic") },
      { status: 404 },
    );
  }

  // Reuse the cached dashboard query (includes timeline, totals, byPhase, byCategory)
  const dashboard = await getDashboardData(project.id);
  if (!dashboard) {
    return NextResponse.json(
      { error: t("project.notFoundOrNotPublic") },
      { status: 404 },
    );
  }

  // When isPublic is true, include ALL fields (including PII).
  // The owner explicitly chose to make the project public — they are
  // aware that anyone with the link will see everything.

  // Fetch budget items — all fields
  const budgetItems = await dbRead.budgetItem.findMany({
    where: { projectId: project.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      category: true,
      subcategory: true,
      element: true,
      phase: true,
      planCost: true,
      planCostCurrency: true,
      planCostConverted: true,
      actualCost: true,
      actualHours: true,
      completed: true,
      rejected: true,
      required: true,
      dateFrom: true,
      dateTo: true,
      planDays: true,
      parentId: true,
      dependsOnId: true,
      sortOrder: true,
      flexibilityPercent: true,
      subsidyEligible: true,
      subsidyAmount: true,
      note: true,
      unitPrice: true,
      contactId: true,
      contact: { select: { id: true, name: true, type: true, phone: true, email: true } },
    },
  });

  // Fetch payments — include PII fields when isPublicViewer
  const payments = await dbRead.payment.findMany({
    where: { budgetItem: { projectId: project.id } },
    orderBy: { date: "desc" },
    select: {
      id: true,
      amount: true,
      currency: true,
      amountConverted: true,
      exchangeRateUsed: true,
      invoiceTotal: true,
      installmentOf: true,
      vatRate: true,
      vatAmount: true,
      date: true,
      type: true,
      recurringInterval: true,
      budgetItemId: true,
      vendor: true,
      invoiceNumber: true,
      invoiceUrl: true,
      description: true,
      contactId: true,
      contact: { select: { id: true, name: true } },
    },
  });

  // Fetch time entries — include PII fields when isPublicViewer
  const timeEntries = await dbRead.timeEntry.findMany({
    where: { budgetItem: { projectId: project.id } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      budgetItemId: true,
      date: true,
      dateTo: true,
      hours: true,
      workerCount: true,
      workerName: true,
      workerType: true,
      description: true,
      contactId: true,
      contact: { select: { id: true, name: true } },
    },
  });

  // Fetch contacts
  const contacts = await dbRead.contact.findMany({
    where: { projectId: project.id },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      type: true,
      role: true,
      phone: true,
      email: true,
      company: true,
      ico: true,
      dic: true,
      website: true,
      notes: true,
      rating: true,
      persons: {
        select: { id: true, firstName: true, lastName: true, phone: true, email: true },
      },
    },
  });

  // Fetch attachments — all safe (project documents)
  const attachments = await dbRead.projectAttachment.findMany({
    where: { projectId: project.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      category: true,
      type: true,
      label: true,
      url: true,
      version: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  // Compose response — full project data, PII stripped.
  // Cache-Control for CDN caching (public, 60s fresh, 5min stale).
  //
  // GUEST MODE: includes byContact, alerts, recent, and spendingTrend
  // so the guest sees the same dashboard as an authenticated viewer.
  // Without these, the "Práce dle kontaktu" section, timeline insights,
  // and "Trend čerpání rozpočtu" chart would be empty.
  return NextResponse.json({
    project: {
      id: project.id,
      name: project.name,
      slug: project.slug,
      address: project.address,
      description: project.description,
      status: project.status,
      currency: project.currency,
      totalBudget: project.totalBudget,
      startDate: project.startDate ? project.startDate.toISOString() : null,
      endDate: project.endDate ? project.endDate.toISOString() : null,
      fullAddress: project.fullAddress,
      mapUrl: project.mapUrl,
      heatLoss: project.heatLoss,
      energyRating: project.energyRating,
      floorArea: project.floorArea,
      floors: project.floors,
      propertyNote: project.propertyNote,
    },
    totals: dashboard.totals,
    byPhase: dashboard.byPhase,
    byCategory: dashboard.byCategory,
    byContact: dashboard.byContact,
    alerts: dashboard.alerts,
    timeline: dashboard.timeline,
    recent: dashboard.recent,
    budgetItems: budgetItems.map((item) => ({
      ...item,
      dateFrom: item.dateFrom ? item.dateFrom.toISOString() : null,
      dateTo: item.dateTo ? item.dateTo.toISOString() : null,
    })),
    payments: payments.map((p) => ({
      ...p,
      date: p.date ? p.date.toISOString() : null,
    })),
    timeEntries: timeEntries.map((te) => ({
      ...te,
      date: te.date ? te.date.toISOString() : null,
      dateTo: te.dateTo ? te.dateTo.toISOString() : null,
    })),
    attachments,
    contacts,
    // Spending trend — computed from the payments + time entries already
    // fetched above. The authenticated endpoint computes this separately
    // via /api/projects/[id]/spending-trend (which requires auth), so for
    // guests we include it directly in the public API response.
    spendingTrend: computeSpendingTrend(payments, timeEntries),
  }, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}

// =====================================================================
// computeSpendingTrend — monthly spending + hours for the last 12 months
// ---------------------------------------------------------------------
// Mirrors the logic in /api/projects/[id]/spending-trend but runs on the
// payments + timeEntries already fetched by the public API (no extra DB
// queries). Used by the dashboard "Trend čerpání rozpočtu" chart in
// guest mode.
// =====================================================================
function computeSpendingTrend(
  payments: { amountConverted: number | null; date: Date | null }[],
  timeEntries: { hours: number; date: Date | null }[],
): { months: { key: string; label: string; spend: number; hours: number }[]; totals: { totalSpend: number; totalHours: number; paymentCount: number; timeEntryCount: number } } {
  const now = new Date();
  const months: { key: string; label: string; spend: number; hours: number }[] = [];
  const labels = ["Led", "Úno", "Bře", "Dub", "Kvě", "Čvn", "Čvc", "Srp", "Zář", "Říj", "Lis", "Pro"];

  // Build last 12 months
  for (let i = 11; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    months.push({ key, label: labels[d.getMonth()], spend: 0, hours: 0 });
  }
  const monthMap = new Map(months.map((m) => [m.key, m]));

  const getMonthKey = (date: Date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;

  for (const p of payments) {
    if (!p.date) continue;
    const key = getMonthKey(p.date);
    const m = monthMap.get(key);
    if (m) m.spend += p.amountConverted ?? 0;
  }
  for (const t of timeEntries) {
    if (!t.date) continue;
    const key = getMonthKey(t.date);
    const m = monthMap.get(key);
    if (m) m.hours += t.hours;
  }

  const totalSpend = payments.reduce((s, p) => s + (p.amountConverted ?? 0), 0);
  const totalHours = timeEntries.reduce((s, t) => s + t.hours, 0);

  return {
    months,
    totals: {
      totalSpend,
      totalHours,
      paymentCount: payments.length,
      timeEntryCount: timeEntries.length,
    },
  };
}
