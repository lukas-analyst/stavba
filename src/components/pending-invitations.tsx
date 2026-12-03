"use client";

// =====================================================================
// PendingInvitations — Bell + popover listing pending project invitations
// ---------------------------------------------------------------------
// Fetches `/api/invitations/pending` (TanStack Query, only when the
// session is authenticated). Renders as a Bell icon with a numeric
// badge in the top bar. Clicking opens a Popover that lists every
// pending invitation: project name, inviter, role badge, accept/reject
// buttons.
//
//   • Accept → POST `/api/invitations/[token]/accept`
//              → on success: invalidate `pending-invitations` +
//                `projects` queries, then redirect to `/?project=<id>`
//   • Reject → POST `/api/invitations/[token]/reject`
//              → on success: invalidate `pending-invitations` query
//
// If the user is not authenticated OR has zero pending invitations,
// this component renders nothing (the top bar layout is unaffected).
//
// i18n: `common.invitations.*` (title, pending, accept, reject, accepted,
// rejected, noPending). Failure toasts reuse `public.invite.toasts.*`
// (already localized) to avoid duplicating keys.
// =====================================================================

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useSession } from "next-auth/react";
import { useTranslations } from "next-intl";
import { Bell, Check, X, Loader2 } from "lucide-react";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { toast } from "sonner";

type PendingInvitation = {
  id: string;
  token: string;
  role: string;
  expiresAt: string;
  createdAt: string;
  project: {
    id: string;
    name: string;
    slug: string;
    owner: {
      id: string;
      name: string | null;
      email: string;
      image: string | null;
    };
  };
};

type PendingResponse = {
  invitations: PendingInvitation[];
};

type RoleId = "viewer" | "editor" | "owner" | "admin";

function isRole(s: string): s is RoleId {
  return s === "viewer" || s === "editor" || s === "owner" || s === "admin";
}

export function PendingInvitations() {
  const { status: sessionStatus } = useSession();
  const t = useTranslations("common.invitations");
  const tInvite = useTranslations("public.invite.toasts");
  const tRoles = useTranslations("roles");
  const router = useRouter();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);

  // Fetch only when the session is authenticated. We don't poll — the
  // list is short-lived and a `refetchOnWindowFocus` is enough to keep
  // it fresh while the user navigates between tabs.
  const { data } = useQuery({
    queryKey: ["pending-invitations"],
    queryFn: async () => {
      const res = await fetch("/api/invitations/pending");
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return (await res.json()) as PendingResponse;
    },
    enabled: sessionStatus === "authenticated",
    staleTime: 60_000,
    refetchOnWindowFocus: true,
  });

  const invitations = data?.invitations ?? [];

  // Accept → create ProjectMember, then redirect to project in the app.
  // The API returns `{ ok: true, projectId }` on success.
  const acceptMutation = useMutation({
    mutationFn: async (token: string) => {
      const res = await fetch(`/api/invitations/${token}/accept`, {
        method: "POST",
      });
      const json = (await res
        .json()
        .catch(() => ({}))) as { ok?: boolean; projectId?: string; error?: string };
      if (!res.ok || !json.ok) {
        throw new Error(json.error || "accept-failed");
      }
      return json;
    },
    onSuccess: (json) => {
      toast.success(t("accepted"));
      // Bust both the pending list (item disappears) and the projects
      // list (the new project shows up in the sidebar).
      qc.invalidateQueries({ queryKey: ["pending-invitations"] });
      qc.invalidateQueries({ queryKey: ["projects"] });
      setOpen(false);
      if (json.projectId) {
        router.push(`/?project=${json.projectId}`);
      }
    },
    onError: () => {
      toast.error(tInvite("acceptFailed"));
    },
  });

  // Reject → mark invitation as rejected; list updates immediately.
  const rejectMutation = useMutation({
    mutationFn: async (token: string) => {
      const res = await fetch(`/api/invitations/${token}/reject`, {
        method: "POST",
      });
      if (!res.ok) {
        const j = (await res
          .json()
          .catch(() => ({}))) as { error?: string };
        throw new Error(j.error || "reject-failed");
      }
    },
    onSuccess: () => {
      toast.success(t("rejected"));
      qc.invalidateQueries({ queryKey: ["pending-invitations"] });
    },
    onError: () => {
      toast.error(tInvite("rejectFailed"));
    },
  });

  // Render nothing if unauthenticated OR no pending invitations.
  // We check `data` to avoid flicker on initial load (the bell should
  // not appear until we KNOW there's something to show).
  if (sessionStatus !== "authenticated") return null;
  if (!data) return null;
  if (invitations.length === 0) return null;

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <button
          type="button"
          aria-label={t("pending", { count: invitations.length })}
          className={cn(
            "relative inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full state-layer-on-surface sm:h-9 sm:w-9",
          )}
        >
          <Bell className="h-5 w-5 text-muted-foreground" />
          {/* Notification count badge — `min-w-5 h-5` per spec,
              primary background, primary-foreground text. */}
          <span
            aria-hidden
            className={cn(
              "absolute -right-0.5 -top-0.5 inline-flex min-w-5 h-5 items-center justify-center rounded-full bg-primary px-1 type-label-sm font-bold text-primary-foreground",
            )}
          >
            {invitations.length}
          </span>
        </button>
      </PopoverTrigger>
      <PopoverContent
        align="end"
        sideOffset={6}
        className="w-80 p-0 border-outline-variant"
        onCloseAutoFocus={(e) => e.preventDefault()}
      >
        {/* Header — title + "you have N pending" subtitle */}
        <div className="border-b border-outline-variant bg-surface-container-low p-3">
          <p className="type-title">{t("title")}</p>
          <p className="type-label-sm text-on-surface-variant">
            {t("pending", { count: invitations.length })}
          </p>
        </div>

        {/* List — each row shows project name, inviter, role, actions */}
        <div className="max-h-[60vh] overflow-y-auto scrollbar-thin">
          {invitations.map((inv) => {
            const inviterName = inv.project.owner.name ?? inv.project.owner.email;
            const role = isRole(inv.role) ? inv.role : "viewer";
            const isAccepting =
              acceptMutation.isPending && acceptMutation.variables === inv.token;
            const isRejecting =
              rejectMutation.isPending && rejectMutation.variables === inv.token;

            return (
              <div
                key={inv.id}
                className="border-b border-outline-variant bg-surface-container-lowest p-3 last:border-b-0"
              >
                <p className="type-label font-semibold truncate">
                  {inv.project.name}
                </p>
                <p className="type-label-sm text-on-surface-variant truncate">
                  {inviterName}
                </p>
                <div className="mt-1.5">
                  <Badge
                    variant="secondary"
                    className="type-label-sm bg-secondary-container text-secondary-container-foreground"
                  >
                    {tRoles(role)}
                  </Badge>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    className="h-7 gap-1.5 rounded-full"
                    disabled={isAccepting || isRejecting}
                    onClick={() => acceptMutation.mutate(inv.token)}
                  >
                    {isAccepting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Check className="h-3.5 w-3.5" />
                    )}
                    {t("accept")}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1.5 rounded-full"
                    disabled={isAccepting || isRejecting}
                    onClick={() => rejectMutation.mutate(inv.token)}
                  >
                    {isRejecting ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <X className="h-3.5 w-3.5" />
                    )}
                    {t("reject")}
                  </Button>
                </div>
              </div>
            );
          })}
        </div>
      </PopoverContent>
    </Popover>
  );
}
