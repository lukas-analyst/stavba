"use client";

import { Suspense, useEffect, useRef } from "react";
import dynamic from "next/dynamic";
import { useSearchParams, useRouter, usePathname } from "next/navigation";
import { useSession } from "next-auth/react";
import { useQueryClient } from "@tanstack/react-query";
import { useProjects } from "@/lib/api";
import { useAppStore, type TabId } from "@/lib/store";
import { TopBar } from "@/components/top-bar";
import { AppSidebar } from "@/components/app-sidebar";
import { ContextualFab } from "@/components/contextual-fab";
import { ProjectDetail } from "@/components/project-detail";
import { EmptyState } from "@/components/empty-state";
import { SessionTimeoutWarning } from "@/components/session-timeout-warning";
import { useKeyboardShortcuts } from "@/hooks/use-keyboard-shortcuts";
import { useIsMobile } from "@/hooks/use-mobile";
import { useSwipeToOpenSidebar } from "@/hooks/use-swipe-sidebar";
import { useGuestClaim } from "@/hooks/use-guest-claim";
import { Loader2, X, AlertCircle, LogIn } from "lucide-react";
import { useTranslations } from "next-intl";

const VALID_TABS: ReadonlySet<TabId> = new Set<TabId>([
  "portfolio",
  "dashboard",
  "budget",
  "payments",
  "time",
  "contacts",
  "timeline",
  "notes",
  "documents",
  "management",
  "telemetry",
  "settings",
  "admin",
]);

// AdminTab is account-level (not project-scoped), so it can render even
// when no project is selected. We lazy-load it separately at the page
// level so the no-project branch doesn't have to go through EmptyState.
const AdminTab = dynamic(() => import("@/components/tabs/admin-tab").then((m) => m.AdminTab), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  ),
});
const SettingsTab = dynamic(() => import("@/components/tabs/settings-tab").then((m) => m.SettingsTab), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  ),
});
const PortfolioTab = dynamic(() => import("@/components/tabs/portfolio-tab").then((m) => m.PortfolioTab), {
  ssr: false,
  loading: () => (
    <div className="flex h-full items-center justify-center">
      <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
    </div>
  ),
});

export default function Home() {
  return (
    <Suspense
      fallback={
        <div className="flex h-screen w-full items-center justify-center bg-background">
          <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
        </div>
      }
    >
      <HomeContent />
    </Suspense>
  );
}

function HomeContent() {
  const { data: projects, isLoading } = useProjects();
  const { status: sessionStatus } = useSession();
  const queryClient = useQueryClient();
  const selectedProjectId = useAppStore((s) => s.selectedProjectId);
  const activeTab = useAppStore((s) => s.activeTab);
  const isGuest = useAppStore((s) => s.isGuest);
  const guestProjectSlug = useAppStore((s) => s.guestProjectSlug);
  const guestLoading = useAppStore((s) => s.guestLoading);
  const guestError = useAppStore((s) => s.guestError);
  const setGuestMode = useAppStore((s) => s.setGuestMode);
  const clearGuestMode = useAppStore((s) => s.clearGuestMode);
  const setGuestLoading = useAppStore((s) => s.setGuestLoading);
  const setGuestError = useAppStore((s) => s.setGuestError);
  const setSelectedProject = useAppStore((s) => s.setSelectedProject);
  const setSelectedProjectId = useAppStore((s) => s.setSelectedProjectId);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const sidebarOpen = useAppStore((s) => s.sidebarOpen);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);

  const searchParams = useSearchParams();
  const router = useRouter();
  const pathname = usePathname();
  const hasInitializedRef = useRef(false);
  const isMobile = useIsMobile();

  useKeyboardShortcuts();
  useSwipeToOpenSidebar();
  // Guest claim — when a guest registers/logs in, attribute their anonymous
  // telemetry activity to their new user account. No-op if there was no
  // guest session (no guestId in localStorage).
  useGuestClaim();

  // === Guest mode detection ===
  // When ?project=<slug>&guest=true is in the URL and the user is
  // unauthenticated, load project data from the public API and inject
  // it into TanStack Query cache. Tab components then read from cache
  // without making separate API calls (staleTime: Infinity).
  //
  // EDGE CASES:
  //   - Session loading: wait (don't fetch yet — the user might be authenticated)
  //   - Project not found / not public: show an error page (NOT redirect to login)
  //   - Authenticated user visits guest URL: clear guest mode, show normal app
  //   - Deep-link tab (?tab=budget): initialize the tab from URL
  useEffect(() => {
    const guestParam = searchParams.get("guest");
    const projectParam = searchParams.get("project");
    const tabParam = searchParams.get("tab");
    const isGuestUrl = guestParam === "true" && !!projectParam;

    // Wait for session to resolve — don't fetch public data if the user
    // might be authenticated (they'd see the normal app instead).
    if (sessionStatus === "loading") return;

    // Clear guest mode if user is authenticated or URL doesn't have guest param.
    // clearGuestMode() also resets guestLoading + guestError (see store.ts).
    if (!isGuestUrl || sessionStatus === "authenticated") {
      if (isGuest) clearGuestMode();
      return;
    }

    // Guest mode — load public project data
    if (isGuestUrl && sessionStatus === "unauthenticated" && !isGuest) {
      setGuestLoading(true);

      // Initialize the tab from URL if provided (deep-link support).
      // This runs BEFORE the data fetch completes so the tab is set
      // correctly when the data arrives.
      if (tabParam && VALID_TABS.has(tabParam as TabId)) {
        setActiveTab(tabParam as TabId);
      }

      let cancelled = false;
      fetch(`/api/projects/${projectParam}/public`)
        .then(async (res) => {
          if (!res.ok) {
            // 404 = project not found or not public — show error page
            // (don't redirect to login — the user might just have a wrong URL)
            throw new Error(res.status === 404 ? "not_found" : "fetch_failed");
          }
          return res.json();
        })
        .then((data) => {
          if (cancelled) return;
          const projectId = data.project.id;
          const slug = data.project.slug;

          // Inject data into TanStack Query cache.
          //
          // GUEST MODE STALETIME: we set staleTime=Infinity + gcTime=Infinity
          // for ALL guest cache entries via setQueryDefaults. This prevents
          // React Query from refetching (the authenticated API would 401)
          // and from garbage-collecting the data when the user switches tabs.
          // The data injected here is the ONLY source — there is no fallback.
          const guestQueryKeys = [
            ["dashboard", projectId],
            ["budget", projectId],
            ["payments", projectId],
            ["time", projectId],
            ["contacts", projectId],
            ["attachments", projectId],
            ["spendingTrend", projectId],
          ];
          for (const key of guestQueryKeys) {
            queryClient.setQueryDefaults(key, {
              staleTime: Infinity,
              gcTime: Infinity,
              refetchOnMount: false,
              refetchOnWindowFocus: false,
              refetchOnReconnect: false,
            });
          }

          // Dashboard data — include ALL fields the DashboardTab expects:
          // totals, byPhase, byCategory, byContact, alerts, timeline, recent.
          // Without byContact/alerts/recent, the "Práce dle kontaktu" section
          // and timeline insights would be empty.
          queryClient.setQueryData(["dashboard", projectId], {
            project: data.project,
            totals: data.totals,
            byPhase: data.byPhase,
            byCategory: data.byCategory,
            byContact: data.byContact ?? [],
            alerts: data.alerts ?? { upcoming: [], overdue: [], unscheduled: [] },
            timeline: data.timeline,
            recent: data.recent ?? { payments: [], timeEntries: [] },
          });

          // Budget items
          queryClient.setQueryData(["budget", projectId], data.budgetItems);

          // Payments
          queryClient.setQueryData(["payments", projectId], data.payments);

          // Time entries
          queryClient.setQueryData(["time", projectId], data.timeEntries);

          // Contacts (if available)
          if (data.contacts) {
            queryClient.setQueryData(["contacts", projectId], data.contacts);
          }

          // Attachments
          queryClient.setQueryData(["attachments", projectId], data.attachments);

          // Spending trend — computed server-side from payments + timeEntries.
          // Without this, the "Trend čerpání rozpočtu" chart would be empty
          // (the authenticated /spending-trend endpoint returns 401 for guests).
          if (data.spendingTrend) {
            queryClient.setQueryData(["spendingTrend", projectId], data.spendingTrend);
          }

          // Set guest mode in store (also clears guestLoading + guestError)
          setGuestMode(projectId, slug);
        })
        .catch((err) => {
          if (cancelled) return;
          // Show error page instead of redirecting to login.
          // The user might have a wrong URL — redirecting them to login
          // would be confusing ("why am I being asked to log in?").
          const message = err?.message === "not_found"
            ? "not_found"
            : "fetch_failed";
          setGuestError(message);
        });
      return () => { cancelled = true; };
    }
  }, [searchParams, sessionStatus, isGuest, clearGuestMode, setGuestMode, setGuestLoading, setGuestError, queryClient, setActiveTab]);

  // === Initialize sidebar state on mount ===
  // Desktop: open by default (or check localStorage)
  // Mobile: closed by default
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (isMobile) {
      setSidebarOpen(false);
    } else {
      const stored = localStorage.getItem("stavba:sidebar-open");
      if (stored !== null) {
        setSidebarOpen(stored === "true");
      } else {
        setSidebarOpen(true);
      }
    }
  }, [isMobile, setSidebarOpen]);

  // Persist sidebar state to localStorage (desktop only)
  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!isMobile) {
      localStorage.setItem("stavba:sidebar-open", String(sidebarOpen));
    }
  }, [sidebarOpen, isMobile]);

  // === URL → Store sync (one-time, on mount) ===
  useEffect(() => {
    const urlProject = searchParams.get("project");
    const urlTab = searchParams.get("tab");

    if (urlProject && projects) {
      const found = projects.find((p) => p.slug === urlProject || p.id === urlProject);
      if (found) {
        setSelectedProjectId(found.id);
      }
    }
    if (urlTab && VALID_TABS.has(urlTab as TabId)) {
      setActiveTab(urlTab as TabId);
    }
  }, [projects]);

  // === Browser back/forward (popstate) → Store sync ===
  // When the user presses the browser back button, the URL changes but
  // our store doesn't automatically update. This listener syncs the
  // store with the new URL so the correct tab/project is shown.
  useEffect(() => {
    const handlePopState = () => {
      const params = new URLSearchParams(window.location.search);
      const urlProject = params.get("project");
      const urlTab = params.get("tab");

      if (urlProject && projects) {
        const found = projects.find((p) => p.slug === urlProject || p.id === urlProject);
        if (found) {
          setSelectedProjectId(found.id);
        }
      }
      if (urlTab && VALID_TABS.has(urlTab as TabId)) {
        setActiveTab(urlTab as TabId);
      }
    };

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [projects, setActiveTab, setSelectedProjectId]);

  // === Store → URL sync ===
  // Use router.push (not replace) so the browser back button works:
  // each tab/project change creates a new history entry, allowing the
  // user to go back to the previous tab instead of leaving the app.
  //
  // GUEST MODE: the URL MUST keep `?project=<slug>&guest=true` at all times
  // — otherwise the middleware (which checks those params to bypass the auth
  // guard) will redirect to /auth/login. So in guest mode we preserve the
  // guest params from the store (guestProjectSlug) and only append/replace
  // the `tab` param when the user switches tabs.
  //
  // RACE CONDITION FIX: while guest mode is being detected (guestLoading=true)
  // or when a guest error occurred, skip the URL sync entirely. The guest
  // detection effect hasn't called setGuestMode() yet, so `isGuest` is still
  // false and this effect would strip the `?guest=true` param, causing the
  // middleware to redirect to /auth/login.
  useEffect(() => {
    if (!hasInitializedRef.current) {
      hasInitializedRef.current = true;
      return;
    }
    // Skip URL sync while guest mode is loading or errored — the guest
    // detection effect is still in progress and `isGuest` hasn't been
    // set yet. Pushing a URL without guest params would trigger a
    // middleware redirect to /auth/login.
    if (guestLoading || guestError) return;

    const params = new URLSearchParams();
    if (isGuest) {
      // Preserve guest params — these are the source of truth for the
      // middleware's guest-mode bypass. Without them the user would be
      // kicked to /auth/login on the next tab switch.
      if (guestProjectSlug) params.set("project", guestProjectSlug);
      params.set("guest", "true");
    } else if (selectedProjectId) {
      const project = projects?.find((p) => p.id === selectedProjectId);
      if (project) {
        params.set("project", project.slug);
      }
    }
    if (activeTab) params.set("tab", activeTab);
    const query = params.toString();
    const nextUrl = query ? `${pathname}?${query}` : pathname;
    router.push(nextUrl);
  }, [selectedProjectId, activeTab, pathname, router, projects, isGuest, guestProjectSlug, guestLoading, guestError]);

  // === Persist last selected project to localStorage (for new sessions) ===
  useEffect(() => {
    if (selectedProjectId && typeof window !== "undefined") {
      localStorage.setItem("stavba:lastProjectId", selectedProjectId);
    }
  }, [selectedProjectId]);

  // === Persist last active tab to localStorage (for new sessions) ===
  useEffect(() => {
    if (activeTab && typeof window !== "undefined") {
      localStorage.setItem("stavba:lastTab", activeTab);
    }
  }, [activeTab]);

  // Auto-select the starred/first project on initial load.
  // Order of precedence: URL param (handled above) → localStorage → starred → first.
  //
  // SKIP in guest mode — the guest's selectedProjectId is set by
  // setGuestMode() from the public API response, not from the projects
  // list (which is empty for unauthenticated guests). Running this effect
  // in guest mode would either do nothing (projects is empty) or, after
  // the guest claims and the projects list loads, accidentally switch
  // away from the guest project to the user's first project.
  useEffect(() => {
    if (isGuest) return; // don't interfere with guest mode
    if (!selectedProjectId && projects && projects.length > 0) {
      // Try localStorage fallback for new sessions without URL param
      if (typeof window !== "undefined") {
        const lastProjectId = localStorage.getItem("stavba:lastProjectId");
        if (lastProjectId && projects.find((p) => p.id === lastProjectId)) {
          setSelectedProjectId(lastProjectId);
          const lastTab = localStorage.getItem("stavba:lastTab");
          if (lastTab && VALID_TABS.has(lastTab as TabId)) {
            setActiveTab(lastTab as TabId);
          }
          return;
        }
      }
      // Fallback: starred or first project
      const starred = projects.find((p) => p.starred);
      setSelectedProject(starred?.id ?? projects[0].id);
    }
  }, [projects, selectedProjectId, setSelectedProject, setSelectedProjectId, setActiveTab, isGuest]);

  const selectedProject = projects?.find((p) => p.id === selectedProjectId);

  // Guest mode — construct a minimal Project object from the guest data
  // so ProjectDetail can render. In guest mode, we don't have the full
  // Project type (no ownerId, isPublic, etc.) but ProjectDetail only
  // needs id + name for rendering tabs.
  const guestProject = isGuest && selectedProjectId
    ? { id: selectedProjectId, name: "", slug: "", address: null, description: null, starred: false, isPublic: true, ownerId: "", status: "", currency: "CZK", totalBudget: 0, startDate: null, endDate: null, categoryOrder: null, notes: null, fullAddress: null, mapUrl: null, heatLoss: null, energyRating: null, floorArea: null, floors: null, propertyNote: null, createdAt: "", updatedAt: "" }
    : undefined;

  return (
    <div className="flex h-screen w-full flex-col overflow-hidden bg-background">
      {/* Session timeout warning — emits a toast 5 min before JWT
          expiry; renders nothing visually. */}
      {!isGuest && !guestError && <SessionTimeoutWarning />}

      {/* TopBar — hidden when guestError is set (the error page is a
          standalone full-screen view, no chrome needed). */}
      {!guestError && <TopBar />}

      {/* Main area: sidebar + content — hidden when guestError is set */}
      {!guestError && (
      <div className="flex flex-1 overflow-hidden">
        {/* === Desktop sidebar (persistent, pushes content) === */}
        {sidebarOpen && !isMobile && (
          <aside className="hidden w-72 shrink-0 border-r md:block">
            <AppSidebar />
          </aside>
        )}

        {/* === Mobile sidebar (drawer overlay) === */}
        {sidebarOpen && isMobile && (
          <>
            {/* Backdrop */}
            <div
              className="fixed inset-0 z-40 bg-black/50 backdrop-blur-sm md:hidden"
              onClick={() => setSidebarOpen(false)}
              aria-hidden="true"
            />
            {/* Drawer
                Accessibility (A1): the drawer is announced as a modal dialog
                so screen-reader users understand focus is constrained to the
                sidebar contents while it's open. Pressing Escape dismisses
                the drawer — same gesture users expect from native dialogs.
                A full focus trap is nice-to-have; role + Escape is the
                minimum bar. */}
            <aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigace"
              onKeyDown={(e) => {
                if (e.key === "Escape") setSidebarOpen(false);
              }}
              className="fixed inset-y-0 left-0 z-50 w-72 max-w-[85vw] border-r bg-background md:hidden"
            >
              <AppSidebar />
              {/* Close button — 44px touch target on mobile (per MD3/Apple HIG) */}
              <button
                onClick={() => setSidebarOpen(false)}
                className="absolute right-2 top-3 flex h-11 w-11 items-center justify-center rounded-md text-muted-foreground hover:bg-muted md:hidden"
                aria-label="Zavřít panel"
              >
                <X className="h-5 w-5" />
              </button>
            </aside>
          </>
        )}

        {/* === Main content === */}
        <main className="flex-1 overflow-y-auto">
          {/* Guest loading state — shown while fetching the public API.
              Uses a centered spinner (same as authenticated loading). */}
          {guestLoading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : !isGuest && (isLoading) ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
            </div>
          ) : isGuest && guestProject ? (
            <ProjectDetail project={guestProject} />
          ) : activeTab === "admin" ? (
            // Admin tab is account-level — render it directly even when
            // no project is selected. When a project IS selected, we still
            // render AdminTab directly (rather than via ProjectDetail) so
            // account-level actions stay decoupled from project state.
            <AdminTab />
          ) : activeTab === "settings" ? (
            <SettingsTab />
          ) : activeTab === "portfolio" ? (
            // Portfolio tab is account-level (spans ALL projects the user
            // can access). Renders regardless of whether a project is
            // selected so the user can compare across projects even while
            // "inside" one of them.
            <PortfolioTab />
          ) : selectedProject ? (
            <ProjectDetail project={selectedProject} />
          ) : (
            <EmptyState />
          )}
        </main>
      </div>
      )}

      {/* Guest error page — full-screen, no TopBar/Sidebar */}
      {guestError && <GuestError error={guestError} />}

      {/* Contextual FAB — mobile only, context-aware per active tab */}
      {(selectedProject || isGuest) && !isGuest && !guestError && <ContextualFab />}
    </div>
  );
}

// ===== GuestError — shown when the guest URL points to a project that
// doesn't exist or isn't public. Instead of silently redirecting to
// /auth/login (which would be confusing — "why am I being asked to log
// in?"), we show a friendly error page with two CTAs:
//   1. "Sign in" — if the user has an account, they can log in and
//      potentially access the project as a member.
//   2. "Go to homepage" — for users who arrived here via a stale link
//      and just want to get to the app.
// ============================================================ */
function GuestError({ error }: { error: string }) {
  const t = useTranslations("guest");
  const router = useRouter();
  const isNotFound = error === "not_found";

  return (
    <div className="flex min-h-full items-center justify-center p-6">
      <div className="max-w-md text-center space-y-4">
        {/* Icon — AlertCircle in danger color */}
        <div className="flex justify-center">
          <div className="flex h-16 w-16 items-center justify-center rounded-full bg-danger-soft">
            <AlertCircle className="h-8 w-8 text-danger" />
          </div>
        </div>

        {/* Title + description */}
        <div className="space-y-2">
          <h1 className="type-title-lg font-semibold text-on-surface">
            {isNotFound ? t("error.notFound.title") : t("error.fetchFailed.title")}
          </h1>
          <p className="type-body text-on-surface-variant leading-relaxed">
            {isNotFound ? t("error.notFound.description") : t("error.fetchFailed.description")}
          </p>
        </div>

        {/* CTAs */}
        <div className="flex flex-col gap-2 pt-2 sm:flex-row sm:justify-center">
          <button
            onClick={() => router.push("/auth/login")}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-full bg-primary px-6 type-body font-medium text-primary-foreground transition-colors hover:bg-primary/90 sm:h-9"
          >
            <LogIn className="h-4 w-4" />
            {t("error.signIn")}
          </button>
          <button
            onClick={() => router.push("/")}
            className="inline-flex h-11 items-center justify-center rounded-full border border-outline-variant px-6 type-body font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high sm:h-9"
          >
            {t("error.home")}
          </button>
        </div>
      </div>
    </div>
  );
}
