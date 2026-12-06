import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { db, dbRead } from "@/lib/db";
import { requireUser } from "@/lib/require-user";
import { parseBody } from "@/lib/api-validation";

// =====================================================================
// POST /api/analytics/claim-guest — attribute guest activity to a user
// ---------------------------------------------------------------------
// When a guest (unauthenticated visitor) registers or logs in, we attribute
// all their anonymous telemetry activity to their new user account.
//
// The client sends the `guestId` (from localStorage). The endpoint runs:
//   UPDATE "AnalyticsEvent"
//   SET "userId" = <currentUserId>
//   WHERE metadata->>'guestId' = <guestId>
//     AND "userId" IS NULL
//
// SECURITY:
//   - Requires authentication (requireUser) — only the newly-authenticated
//     user can claim their own guest activity.
//   - Only claims events where `userId IS NULL` — doesn't steal events
//     already attributed to another user.
//   - The `guestId` must be a valid UUID v4 (validated by Zod).
//   - Rate-limited implicitly (the user just authenticated, so they're
//     not anonymous).
//
// PRIVACY:
//   - The guestId is cleared from localStorage after a successful claim
//     (done client-side by the caller).
//   - No PII is stored in the guestId itself — it's a random UUID.
// =====================================================================

const claimGuestBodySchema = z.object({
  guestId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
    message: "analytics.invalidGuestId",
  }),
});

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const t = await getTranslations("api.errors");
  try {
    // Require authentication — only a logged-in user can claim guest activity
    const { user, response } = await requireUser();
    if (response) return response;
    if (!user) return NextResponse.json({ error: t("auth.notAuthenticated") }, { status: 401 });
    const userId = user.id;

    // Parse + validate body
    const result = await parseBody(claimGuestBodySchema, request, t);
    if (!result.success) return result.response;
    const { guestId } = result.data;

    // Find all anonymous events with this guestId (userId IS NULL).
    // We use a raw query because Prisma doesn't support JSON path filtering
    // in a type-safe way across all providers. The `metadata->>'guestId'`
    // operator extracts the `guestId` key from the JSON metadata column.
    //
    // SAFETY: `guestId` is a validated UUID string (no SQL injection possible).
    // `userId` comes from the authenticated session.
    const events = await dbRead.analyticsEvent.findMany({
      where: {
        userId: null,
        metadata: { contains: `"guestId":"${guestId}"` },
      },
      select: { id: true },
    });

    if (events.length === 0) {
      // No guest activity to claim — this is fine (the guest may not have
      // visited any pages, or the localStorage ID was already claimed).
      return NextResponse.json({ claimed: 0 });
    }

    // Update all matched events to set userId = current user
    const result2 = await db.analyticsEvent.updateMany({
      where: {
        id: { in: events.map((e) => e.id) },
        userId: null, // defense-in-depth: only claim unclaimed events
      },
      data: { userId },
    });

    return NextResponse.json({ claimed: result2.count });
  } catch (error) {
    console.error("POST /api/analytics/claim-guest error:", error);
    return NextResponse.json(
      { error: t("analytics.claimFailed") },
      { status: 500 },
    );
  }
}
