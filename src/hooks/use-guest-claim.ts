"use client";

import { useEffect, useRef } from "react";
import { useSession } from "next-auth/react";
import { getGuestId, clearGuestId } from "@/lib/guest-id";

// =====================================================================
// useGuestClaim — attribute anonymous guest activity to a user account
// ---------------------------------------------------------------------
// When a guest (unauthenticated visitor) registers or logs in, we call
// `/api/analytics/claim-guest` to attribute all their anonymous telemetry
// events (page views, tab switches, time spent) to their new user account.
//
// This hook watches the session status. When it transitions from
// "unauthenticated" to "authenticated", it:
//   1. Reads the `guestId` from localStorage (set during guest mode).
//   2. POSTs it to `/api/analytics/claim-guest`.
//   3. On success, clears the `guestId` from localStorage (so it can't
//      be double-claimed).
//
// The hook is idempotent — it uses a ref to ensure the claim only fires
// once per session, even if the component re-renders.
//
// This hook should be mounted ONCE at the app root (e.g., in the layout
// or a top-level provider). It does nothing if there was no guest session.
// =====================================================================

export function useGuestClaim() {
  const { status, data: session } = useSession();
  const hasClaimedRef = useRef(false);

  useEffect(() => {
    // Only claim when the user is authenticated AND we haven't already
    // claimed in this session.
    if (status !== "authenticated" || hasClaimedRef.current) return;

    // Only claim if we have a session user ID
    if (!session?.user) return;

    // Read the guestId from localStorage — if there isn't one, the user
    // was never in guest mode, so there's nothing to claim.
    const guestId = getGuestId();
    if (!guestId) return;

    hasClaimedRef.current = true;

    // Fire the claim request (non-blocking — telemetry must never break UX)
    const payload = JSON.stringify({ guestId });
    try {
      void fetch("/api/analytics/claim-guest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: payload,
        keepalive: true,
      }).then((res) => {
        if (res.ok) {
          // Success — clear the guestId so it can't be double-claimed
          clearGuestId();
        } else {
          // Claim failed — reset the ref so we can retry on next render
          hasClaimedRef.current = false;
        }
      }).catch(() => {
        // Network error — reset the ref so we can retry
        hasClaimedRef.current = false;
      });
    } catch {
      // ignore
    }
  }, [status, session]);
}
