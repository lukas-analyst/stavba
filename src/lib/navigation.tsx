"use client";

import {
  LayoutDashboard,
  Table2,
  Receipt,
  Clock,
  Users,
  CalendarRange,
  FileText,
  Settings,
  Activity,
  Briefcase,
  FolderOpen,
} from "lucide-react";
import type { TabId } from "@/lib/store";
import { useTranslations } from "next-intl";

// Shared navigation configuration — used by both AppSidebar (desktop/mobile)
// and any other component that needs to reference tab metadata.
//
// MD3 NavigationRail / NavigationDrawer organization:
//   Sekce "Hlavní":    dashboard (Přehled), management (Správa projektu)
//   Sekce "Práce":      budget, payments, time
//   Sekce "Organizace": contacts, timeline, notes, telemetry
//
// `section` groups items into labeled sections (MD3 pattern).
// `minRole` enforces role-based visibility — items whose `minRole` is
// above the user's current project role are filtered out of the sidebar
// (and out of any deep-link / prefetch path).
//
// LABELS: Previously hard-coded in Czech ("Přehled", "Rozpočet", …).
// Now the `labelKey` points to a message bundle path (`nav.items.dashboard`)
// and the localized label is resolved via `useTranslations()` at render
// time (see `useLocalizedNav()`).
export type NavSection = "main" | "work" | "organization";

// The role required to SEE this nav item. Defaults to "viewer" when
// omitted. `admin` is reserved for the global Telemetry tab — only
// admins (or project owners for the per-project view) can see it.
export type NavMinRole = "viewer" | "editor" | "owner" | "admin";

export type NavItem = {
  id: TabId;
  // i18n key suffix — `nav.items.<labelKey>` resolves to the localized string.
  labelKey: string;
  icon: React.ComponentType<{ className?: string }>;
  section: NavSection;
  minRole?: NavMinRole;
};

export const NAV_ITEMS: NavItem[] = [
  // Portfolio — cross-project overview. Visible in the sidebar only when
  // the user has 2+ projects (filter applied in `AppSidebar`). At the
  // TabId / routing level it is always valid so deep-linking keeps working.
  { id: "portfolio", labelKey: "portfolio", icon: Briefcase, section: "main" },
  { id: "dashboard", labelKey: "dashboard", icon: LayoutDashboard, section: "main" },
  { id: "budget", labelKey: "budget", icon: Table2, section: "work" },
  { id: "payments", labelKey: "payments", icon: Receipt, section: "work" },
  { id: "time", labelKey: "time", icon: Clock, section: "work" },
  { id: "contacts", labelKey: "contacts", icon: Users, section: "organization" },
  { id: "timeline", labelKey: "timeline", icon: CalendarRange, section: "organization" },
  { id: "notes", labelKey: "notes", icon: FileText, section: "organization" },
  { id: "documents", labelKey: "documents", icon: FolderOpen, section: "organization" },
  { id: "management", labelKey: "management", icon: Settings, section: "main", minRole: "editor" },
  { id: "telemetry", labelKey: "telemetry", icon: Activity, section: "organization", minRole: "admin" },
];

// =====================================================================
// GUEST_VISIBLE_TABS — tabs available to unauthenticated guest viewers
// ---------------------------------------------------------------------
// When a user opens `/?project=<slug>&guest=true`, they see the full app
// chrome (TopBar + AppSidebar) but in read-only mode. Only these tabs
// are visible — they cover the "viewing" use case (dashboard, budget,
// payments, time, contacts, timeline).
//
// Excluded by design:
//   - portfolio    → guest has only 1 project (the one in the URL)
//   - notes        → notes are editor-only (private scratchpad)
//   - management   → editor+ only (project settings, sharing, audit)
//   - telemetry    → admin only
//   - admin        → admin only (account-level)
//   - settings     → account-level (guest has no account)
// =====================================================================
export const GUEST_VISIBLE_TABS: ReadonlySet<TabId> = new Set<TabId>([
  "dashboard",
  "budget",
  "payments",
  "time",
  "contacts",
  "timeline",
  "documents",
]);

// Section metadata (id + i18n key + order) — used for rendering section headings.
// `labelKey` resolves to `nav.sections.<labelKey>` in the message bundle.
export const NAV_SECTIONS: { id: NavSection; labelKey: string }[] = [
  { id: "main", labelKey: "main" },
  { id: "work", labelKey: "work" },
  { id: "organization", labelKey: "organization" },
];

// =====================================================================
// Localized variant of `NavItem` — returned by `useLocalizedNav()` with the
// resolved label attached. Consumers rendering the label (AppSidebar's
// NavButton) should accept this type instead of the raw `NavItem`.
export type LocalizedNavItem = NavItem & { label: string };

// useLocalizedNav — resolves NAV_ITEMS / NAV_SECTIONS with current locale
// ---------------------------------------------------------------------
// Returns the same arrays but with `label` (localized string) attached,
// so consumers don't need to call `useTranslations()` themselves.
//
// Usage:
//   const { items, sections } = useLocalizedNav();
//   items[0].label // → "Přehled" (cs) or "Overview" (en)
// =====================================================================
export function useLocalizedNav(): {
  items: LocalizedNavItem[];
  sections: ((typeof NAV_SECTIONS)[number] & { label: string })[];
} {
  const t = useTranslations("nav");
  const items: LocalizedNavItem[] = NAV_ITEMS.map((item) => ({
    ...item,
    label: t(`items.${item.labelKey}`),
  }));
  const sections = NAV_SECTIONS.map((section) => ({
    ...section,
    label: t(`sections.${section.labelKey}`),
  }));
  return { items, sections };
}
