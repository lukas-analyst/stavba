import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { parseBody } from "@/lib/api-validation";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// =====================================================================
// POST /api/analytics/guest — public telemetry endpoint for guest viewers
// ---------------------------------------------------------------------
// Unauthenticated guests can view a public project via `?project=<slug>&guest=true`.
// To track their activity (page views, tab switches, time spent) for the
// project owner's analytics dashboard, we accept telemetry events WITHOUT
// requiring authentication.
//
// The events are stored with `userId = null` and `metadata.guestId = <uuid>`.
// When the guest later registers or logs in, the `/api/analytics/claim-guest`
// endpoint attributes all events with their `guestId` to their new user ID.
//
// SECURITY:
//   - Rate-limited per IP (30 events / minute) to prevent flooding.
//   - Only accepts SAFE event types (page_view, guest_session_start,
//     guest_session_end). Mutation events (add_payment, edit_budget_item,
//     etc.) are rejected — guests can't perform mutations anyway, so any
//     such event would be a spoofing attempt.
//   - The `guestId` must be a valid UUID v4 (validated by Zod).
//   - The `projectId` must be a valid cuid (validated by Zod).
//   - Metadata is capped at 4KB (same as the authenticated endpoint).
//   - CSRF: the middleware's CSRF guard applies (same-origin check via
//     Sec-Fetch-Site / Origin headers).
//
// This endpoint is bypassed by the middleware's auth guard (see
// `src/middleware.ts` — the `isGuestAnalyticsApi` check).
// =====================================================================

// Body schema — same as the authenticated endpoint + required guestId + projectId
const guestAnalyticsBodySchema = z.object({
  eventType: z.string().trim().min(1).max(100),
  pageUrl: z.string().max(500).nullish(),
  timeSpent: z.number().finite().nonnegative().nullish(),
  guestId: z.string().regex(/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i, {
    message: "analytics.invalidGuestId",
  }),
  projectId: z.string().min(20).max(32).regex(/^[a-z0-9]+$/i, {
    message: "generic.invalidId",
  }),
  metadata: z.unknown().nullish(),
});

// Only safe event types are accepted — no mutation events.
const ALLOWED_GUEST_EVENT_TYPES = new Set([
  "page_view",
  "guest_session_start",
  "guest_session_end",
]);

const MAX_METADATA_LENGTH = 4000;

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const t = await getTranslations("api.errors");
  try {
    // ── Rate limit: 30 events / minute per IP ──
    // Guests don't have a user ID, so we rate-limit by IP address.
    // This prevents a malicious actor from flooding the analytics table
    // with garbage events.
    const ip = getClientIp(request);
    const { limited, retryAfter } = checkRateLimit(`guest-analytics:${ip}`, {
      windowMs: 60 * 1000, // 1 minute
      max: 30,
    });
    if (limited) {
      return NextResponse.json(
        { error: t("analytics.rateLimited") },
        { status: 429, headers: { "Retry-After": String(retryAfter) } },
      );
    }

    // Parse + validate body (Zod)
    const result = await parseBody(guestAnalyticsBodySchema, request, t);
    if (!result.success) return result.response;
    const { eventType, pageUrl, timeSpent, guestId, projectId, metadata } = result.data;

    // Reject mutation event types — guests can't perform mutations, so any
    // such event is a spoofing attempt.
    if (!ALLOWED_GUEST_EVENT_TYPES.has(eventType)) {
      return NextResponse.json(
        { error: t("analytics.eventTypeNotAllowed") },
        { status: 400 },
      );
    }

    // Build metadata — always include guestId + projectId so the claim
    // endpoint can find these events later.
    const enrichedMetadata = {
      ...(metadata && typeof metadata === "object" ? metadata : {}),
      guestId,
      projectId,
      isGuest: true,
    };

    // Stringify + cap metadata at 4KB (same as authenticated endpoint)
    const metadataStr = JSON.stringify(enrichedMetadata).slice(0, MAX_METADATA_LENGTH);

    // Store the event with userId = null — it will be attributed to the
    // user's account later if they register/login.
    await db.analyticsEvent.create({
      data: {
        userId: null,
        eventType,
        pageUrl: pageUrl ?? null,
        timeSpent: timeSpent != null ? Math.round(timeSpent) : null,
        metadata: metadataStr,
      },
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error("POST /api/analytics/guest error:", error);
    return NextResponse.json(
      { error: t("analytics.createFailed") },
      { status: 500 },
    );
  }
}
