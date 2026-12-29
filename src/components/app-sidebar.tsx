"use client";

import { useCallback, useMemo } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import { Settings, LogIn, Eye } from "lucide-react";
import { useTranslations } from "next-intl";
import { useLocalizedNav, GUEST_VISIBLE_TABS, type LocalizedNavItem } from "@/lib/navigation";
import { useAppStore } from "@/lib/store";
import { useProjects, useProjectMembers } from "@/lib/api";
import { computeUserRole, roleClears } from "@/lib/roles";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { useIsMobile } from "@/hooks/use-mobile";
import { HelpButton } from "@/components/help-button";

// ===== AppSidebar — MD3 NavigationRail / NavigationDrawer =====
//
// Material Design 3 navigation pattern:
//   - Tonal surface-container-low background (subtle contrast from main content)
//   - Grouped sections with labels (Hlavní / Práce / Organizace)
//   - Active item: pill-shaped indicator (rounded-full)
//     with surface-container-high tonal fill + primary text/icon
//   - Inactive items: on-surface-variant text, hover state layer
//   - Settings button pinned to bottom (navigates to /auth/settings)
//
// Responsive:
//   - Desktop (md+): permanent rail, full labels visible
//   - Mobile: drawer (overlay), closes on navigation
//
// (FAB-in-rail intentionally omitted per design decision.)
//
// NOTE: Project-level actions (Upravit projekt, Report PDF, Historie změn,
// Export/Import JSON, CSV exports) used to live in the "Nastavení" dropdown
// at the bottom of this sidebar. As of task `settings-rework`, that dropdown
// was replaced with a simple navigation button to /auth/settings. Those
// project actions are still available via the Správa projektu tab.
export function AppSidebar() {
  const activeTab = useAppStore((s) => s.activeTab);
  const setActiveTab = useAppStore((s) => s.setActiveTab);
  const selectedProjectId = useAppStore((s) => s.selectedProjectId);
  const setSidebarOpen = useAppStore((s) => s.setSidebarOpen);
  const isGuest = useAppStore((s) => s.isGuest);
  const guestProjectSlug = useAppStore((s) => s.guestProjectSlug);
  const tSidebar = useTranslations("sidebar");
  const router = useRouter();

  // Role-based UI: fetch the current user (session), the projects list
  // (for the selected project's `ownerId`) and the project's members.
  // The computed `userRole` drives which nav items are visible.
  //
  // In GUEST mode, these queries return nothing (unauthenticated) — but
  // that's fine: we short-circuit below and use GUEST_VISIBLE_TABS instead
  // of the role-based filter.
  const { data: session } = useSession();
  const { data: projects } = useProjects();
  const { data: membersData } = useProjectMembers(selectedProjectId);

  const selectedProject = useMemo(
    () => projects?.find((p) => p.id === selectedProjectId),
    [projects, selectedProjectId],
  );

  const userRole = useMemo(
    () =>
      computeUserRole({
        session,
        projectId: selectedProjectId,
        project: selectedProject,
        members: membersData?.members,
      }),
    [session, selectedProjectId, selectedProject, membersData],
  );

  const isMobile = useIsMobile();

  const handleNavClick = useCallback(
    (tabId: typeof activeTab) => {
      setActiveTab(tabId);
      // Close sidebar on mobile after navigation (MD3 drawer pattern)
      if (isMobile) {
        setSidebarOpen(false);
      }
    },
    [setActiveTab, setSidebarOpen, isMobile],
  );

  // Navigate to the login page. In guest mode we preserve the project
  // slug in the callback URL so that after authentication the user can
  // be offered to re-open the same project (the middleware clears guest
  // mode once a session exists, so the user lands on the normal app).
  const handleSignIn = useCallback(() => {
    const callbackUrl = guestProjectSlug
      ? `/?project=${encodeURIComponent(guestProjectSlug)}`
      : "/";
    router.push(`/auth/login?callbackUrl=${encodeURIComponent(callbackUrl)}`);
  }, [router, guestProjectSlug]);

  // Localized navigation items + sections (resolved via next-intl).
  // `useLocalizedNav` returns the same arrays as NAV_ITEMS / NAV_SECTIONS
  // but with a localized `label` field attached.
  const { items: navItems, sections: navSections } = useLocalizedNav();

  // Group items by section for rendering — filter out items whose
  // `minRole` is above the user's current role in the selected project.
  // `userRole` falls back to "viewer" when no project is selected, so
  // restricted items (management, telemetry) stay hidden until a project
  // is picked.
  //
  // Portfolio tab is a special case — it spans ALL projects the user can
  // access, so it's only meaningful when there are 2+ projects to compare.
  // With 0 or 1 project we hide it from the sidebar (deep-linking still
  // works because the tab ID stays in VALID_TABS).
  //
  // GUEST MODE: bypass role-based filtering entirely — guests always see
  // the fixed GUEST_VISIBLE_TABS set (dashboard, budget, payments, time,
  // contacts, timeline). No management/telemetry/admin/settings.
  const visibleItems = useMemo(() => {
    if (isGuest) {
      return navItems.filter((item) => GUEST_VISIBLE_TABS.has(item.id));
    }
    const projectCount = projects?.length ?? 0;
    return navItems.filter((item) => {
      if (!roleClears(userRole, item.minRole)) return false;
      if (item.id === "portfolio" && projectCount < 2) return false;
      return true;
    });
  }, [isGuest, userRole, navItems, projects]);
  const itemsBySection = navSections.map((section) => ({
    section,
    items: visibleItems.filter((t) => t.section === section.id),
  })).filter((g) => g.items.length > 0);

  return (
    <nav className="flex h-full flex-col bg-surface-container-low">
      {/* Navigation sections — scrollable if content overflows */}
      <div className="flex-1 overflow-y-auto scrollbar-thin px-2 py-3">
        {itemsBySection.map(({ section, items }, sectionIdx) => (
          <div key={section.id} className={cn(sectionIdx > 0 && "mt-4")}>
            {/* Section heading (MD3 label style) */}
            <div
              className="px-4 pb-1.5 pt-1 type-overline text-on-surface-variant/70"
              aria-label={section.label}
            >
              {section.label}
            </div>
            {/* Section items */}
            <div className="space-y-0.5">
              {items.map((tab) => (
                <NavButton
                  key={tab.id}
                  tab={tab}
                  isActive={activeTab === tab.id}
                  onClick={() => handleNavClick(tab.id)}
                />
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Footer — pinned to bottom (MD3 footer pattern).

          GUEST MODE: instead of Settings + Help, show a guest-mode info
          card with a prominent "Sign in" button. The guest has no
          account, so Settings (account-level) doesn't apply. Help is
          still useful but secondary — we keep the focus on the sign-in
          CTA so the guest knows how to upgrade to an editable session.

          AUTHENTICATED: Settings button (switches to in-app settings tab)
          + Help button. */}
      {isGuest ? (
        <div className="border-t border-outline-variant p-3 space-y-2.5">
          {/* Guest mode info card — MD3 tonal surface-container */}
          <div className="rounded-2xl bg-surface-container p-3 space-y-1.5">
            <div className="flex items-center gap-2">
              <Eye className="h-4 w-4 shrink-0 text-primary" />
              <span className="type-label font-semibold text-on-surface">
                {tSidebar("guestMode")}
              </span>
            </div>
            <p className="type-label-sm leading-snug text-on-surface-variant">
              {tSidebar("guestInfo")}
            </p>
          </div>
          {/* Sign in — primary CTA for guests */}
          <Button
            onClick={handleSignIn}
            className="w-full min-h-[44px] justify-center gap-2 rounded-full sm:min-h-9"
          >
            <LogIn className="h-4 w-4 shrink-0" />
            {tSidebar("signIn")}
          </Button>
        </div>
      ) : (
        <div className="border-t border-outline-variant p-2 space-y-1">
          <Button
            variant="ghost"
            onClick={() => useAppStore.getState().setActiveTab("settings")}
            className="w-full min-h-[44px] justify-start gap-2.5 px-3 type-body font-medium state-layer-on-surface rounded-full sm:min-h-9"
          >
            <Settings className="h-4 w-4 shrink-0" />
            {tSidebar("settings")}
          </Button>
          <HelpButton />
        </div>
      )}
    </nav>
  );
}

// ===== Navigation button (MD3 NavigationRail item) =====
// Active state: pill-shaped tonal indicator (primary-container)
// Inactive: on-surface-variant text + hover state layer
function NavButton({
  tab,
  isActive,
  onClick,
}: {
  tab: LocalizedNavItem;
  isActive: boolean;
  onClick: () => void;
}) {
  const Icon = tab.icon;

  return (
    <button
      onClick={onClick}
      onMouseEnter={() => {
        // Eagerly prefetch the tab's data on hover so the switch
        // feels instant when the user finally clicks. The actual
        // prefetch logic lives in <ProjectDetail />.
        window.dispatchEvent(
          new CustomEvent("stavba:prefetch-tab", { detail: tab.id }),
        );
      }}
      aria-current={isActive ? "page" : undefined}
      className={cn(
        "group relative flex w-full items-center gap-3 rounded-full px-4 py-2.5 type-body font-medium transition-all duration-150 min-h-[44px] sm:min-h-0",
        "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
        isActive
          ? // Active: MD3 primary-container tonal pill — most prominent highlight.
            // primary-container is a soft tint of the primary color, clearly
            // distinguishing the active item from inactive ones and from the
            // sidebar's surface-container-low background.
            "bg-primary-container text-primary-container-foreground font-semibold shadow-sm"
          : // Inactive: subtle text + state layer on hover
            "text-on-surface-variant hover:bg-surface-container-high",
      )}
    >
      {/* Icon */}
      <span className="relative shrink-0">
        <Icon className={cn("h-5 w-5", isActive && "text-primary-container-foreground")} />
      </span>
      {/* Label */}
      <span className={cn(isActive && "font-semibold")}>{tab.label}</span>
    </button>
  );
}
