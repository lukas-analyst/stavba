// =====================================================================
// Guest ID — persistent anonymous identifier for guest-mode telemetry
// ---------------------------------------------------------------------
// When an unauthenticated user visits a project via `?project=<slug>&guest=true`,
// we generate a random `guestId` and store it in localStorage. This ID is
// attached to every telemetry event the guest generates (page views, tab
// switches, time spent) so we can later attribute that activity to the
// user's account IF they register or log in.
//
// The attribution happens via `/api/analytics/claim-guest` — called from
// the client when the session becomes authenticated. The endpoint runs:
//   UPDATE analytics_events SET userId = <newUserId>
//   WHERE metadata->>'guestId' = <guestId> AND userId IS NULL
//
// SECURITY:
//   - The guestId is a random UUID — it is NOT derived from any PII.
//   - It is only used for telemetry attribution — it grants NO access.
//   - It persists across sessions (localStorage) so a guest who returns
//     later and then registers still has their activity attributed.
//   - It is cleared after a successful claim to avoid double-attribution.
//
// PRIVACY:
//   - The guestId is stored ONLY in the user's browser (localStorage).
//   - It is sent to our own /api/analytics/guest endpoint (same origin).
//   - It is NEVER sent to third parties.
// =====================================================================

const GUEST_ID_KEY = "stavba:guest-id";
const GUEST_ID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Generate a cryptographically random UUID v4.
 * Falls back to a non-crypto random if `crypto.randomUUID` is unavailable
 * (old browsers / non-secure contexts).
 */
function generateUUID(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  // Fallback: RFC 4122 v4 using Math.random (less ideal but widely supported)
  // Format: xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx (y = 8, 9, a, or b)
  const hex = "0123456789abcdef";
  let uuid = "";
  for (let i = 0; i < 36; i++) {
    if (i === 8 || i === 13 || i === 18 || i === 23) {
      uuid += "-";
    } else if (i === 14) {
      uuid += "4";
    } else if (i === 19) {
      uuid += hex[(Math.random() * 4) | 8];
    } else {
      uuid += hex[(Math.random() * 16) | 0];
    }
  }
  return uuid;
}

/**
 * Get the guest ID from localStorage. If it doesn't exist, generate a new
 * one and persist it. Returns `null` if localStorage is unavailable (SSR,
 * privacy mode, etc.).
 *
 * The ID is validated against the UUID regex on read — if the stored value
 * is corrupted or tampered with, a fresh one is generated.
 */
export function getGuestId(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = localStorage.getItem(GUEST_ID_KEY);
    if (stored && GUEST_ID_REGEX.test(stored)) {
      return stored;
    }
    // Generate + persist a new one
    const newId = generateUUID();
    localStorage.setItem(GUEST_ID_KEY, newId);
    return newId;
  } catch {
    // localStorage unavailable (privacy mode, quota, etc.)
    return null;
  }
}

/**
 * Clear the guest ID from localStorage. Called after a successful claim
 * (when the guest registers/logs in and their anonymous activity has been
 * attributed to their account).
 */
export function clearGuestId(): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.removeItem(GUEST_ID_KEY);
  } catch {
    // ignore
  }
}
