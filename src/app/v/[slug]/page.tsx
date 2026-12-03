"use client";

import { Fragment, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { useTranslations, useLocale } from "next-intl";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  CardDescription,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { ExternalLinkButton } from "@/components/ui/external-link-button";
import {
  formatCzk,
  formatNumber,
  formatDate,
  PHASE_DOT_COLORS,
  PHASE_COLORS,
  normalizePhase,
  type PhaseId,
} from "@/lib/format";
import { cn } from "@/lib/utils";
import type { Locale } from "@/i18n/config";
import { BRAND } from "@/i18n/brand";
import {
  Wallet,
  ClipboardList,
  CreditCard,
  Clock,
  Users,
  CalendarRange,
  Lock,
  CheckCircle2,
  Circle,
  XCircle,
  ChevronRight,
} from "lucide-react";

// =====================================================================
// PublicViewerPage — full read-only project viewer at /v/[slug]
// ---------------------------------------------------------------------
// Reachable at `/v/[slug]` without authentication (middleware lets
// `/v/*` through — see src/middleware.ts). The page fetches the SAME
// endpoint as `/p/[slug]` (`/api/projects/[slug]/public`) but expects
// `project.isPublicViewer === true`. When that flag is on, the API
// response includes PII fields (vendor names, worker names, contacts,
// invoice numbers, …) so the viewer can show the FULL project view
// read-only.
//
// Routing rules:
//   • API 404 (project not found OR not public)  → redirect to /auth/login
//   • isPublicViewer !== true                    → redirect to /p/[slug]
//                                                 (fall back to limited view)
//
// Layout: sidebar (left, w-64 on desktop) + content area (right).
// On mobile the sidebar is hidden and a horizontal tab strip replaces
// it at the top of the content area.
//
// i18n: namespace `public.viewer.*` (title, readOnly, login, loading,
// budget.title, payments.title, …). Sidebar tab labels reuse the
// existing `nav.items.*` keys for consistency with the main app.
// Dashboard tab reuses `public.project.phases.*` + `public.viewer.kpi.*`.
// =====================================================================

// ─────────────────────────────────────────────────────────────────────
// Types — mirror the shape returned by /api/projects/[slug]/public
// PII fields (vendor, workerName, contact, contacts[]) are optional
// because the API only includes them when isPublicViewer === true.
// ─────────────────────────────────────────────────────────────────────

type ViewerProject = {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  description: string | null;
  status: string;
  currency: string;
  totalBudget: number;
  startDate: string | null;
  endDate: string | null;
  isPublicViewer: boolean;
  fullAddress: string | null;
  mapUrl: string | null;
  studyUrl: string | null;
  documentationUrl: string | null;
  heatLoss: number | null;
  energyRating: string | null;
  floorArea: number | null;
  floors: number | null;
  propertyNote: string | null;
};

type ViewerTotals = {
  planTotal: number;
  actualTotal: number;
  remaining: number;
  burnRate: number;
  hoursTotal: number;
  daysPlanned: number;
  itemCount: number;
  requiredCount: number;
  completedCount: number;
  savedTotal?: number;
  worstCase?: number;
  worstCaseRemaining?: number;
  projectedFinal?: number;
  projectedOverrun?: number;
  avgOverrunRatio?: number;
};

type ViewerPhase = {
  phase: string;
  plan: number;
  actual: number;
  hours: number;
  plannedHours: number;
  count: number;
  completedCount: number;
  inProgress: boolean;
  startingSoon: boolean;
};

type ViewerCategory = {
  category: string;
  plan: number;
  actual: number;
  hours: number;
  count: number;
};

type ViewerTimelineItem = {
  id: string;
  category: string;
  subcategory: string | null;
  element: string | null;
  phase: string;
  dateFrom: string | null;
  dateTo: string | null;
  planCost: number | null;
  actualCost: number;
  planDays: number | null;
  required: boolean;
  completed: boolean;
  rejected: boolean;
  parentId: string | null;
  parentSubcategory: string | null;
  dependsOnId: string | null;
};

type ViewerBudgetItem = {
  id: string;
  category: string;
  subcategory: string | null;
  element: string | null;
  phase: string;
  planCost: number | null;
  planCostCurrency: string | null;
  planCostConverted: number | null;
  actualCost: number;
  actualHours: number;
  completed: boolean;
  rejected: boolean;
  required: boolean;
  dateFrom: string | null;
  dateTo: string | null;
  planDays: number | null;
  parentId: string | null;
  dependsOnId: string | null;
  sortOrder: number;
  flexibilityPercent: number | null;
  subsidyEligible: boolean;
  subsidyAmount: number | null;
  // PII fields — only present when isPublicViewer === true
  note?: string | null;
  unitPrice?: string | null;
  contactId?: string | null;
  contact?: { id: string; name: string; type: string; phone: string | null; email: string | null } | null;
};

type ViewerPayment = {
  id: string;
  amount: number;
  currency?: string | null;
  amountConverted?: number;
  exchangeRateUsed?: number | null;
  invoiceTotal: number | null;
  installmentOf: string | null;
  vatRate: number | null;
  vatAmount: number | null;
  date: string;
  type: string;
  recurringInterval?: string | null;
  budgetItemId: string;
  // PII fields — only present when isPublicViewer === true
  vendor?: string | null;
  invoiceNumber?: string | null;
  invoiceUrl?: string | null;
  description?: string | null;
  contactId?: string | null;
  contact?: { id: string; name: string } | null;
};

type ViewerTimeEntry = {
  id: string;
  budgetItemId: string;
  date: string;
  dateTo: string | null;
  hours: number;
  workerCount: number;
  // PII fields — only present when isPublicViewer === true
  workerName?: string;
  workerType?: string;
  description?: string | null;
  contactId?: string | null;
  contact?: { id: string; name: string } | null;
};

type ViewerAttachment = {
  id: string;
  category: string;
  label: string;
  url: string;
  version: number;
  sortOrder: number;
  createdAt?: string;
  updatedAt?: string;
};

type ViewerContactPerson = {
  id: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
};

type ViewerContact = {
  id: string;
  name: string;
  type: string;
  role: string | null;
  phone: string | null;
  email: string | null;
  company: string | null;
  ico: string | null;
  dic: string | null;
  website: string | null;
  notes: string | null;
  rating: number | null;
  persons?: ViewerContactPerson[];
};

type ViewerResponse = {
  project: ViewerProject;
  totals: ViewerTotals;
  byPhase: ViewerPhase[];
  byCategory: ViewerCategory[];
  timeline: ViewerTimelineItem[];
  budgetItems: ViewerBudgetItem[];
  payments: ViewerPayment[];
  timeEntries: ViewerTimeEntry[];
  attachments: ViewerAttachment[];
  contacts?: ViewerContact[];
};

// ─────────────────────────────────────────────────────────────────────
// Tab definition
// ─────────────────────────────────────────────────────────────────────

type ViewerTab =
  | "dashboard"
  | "budget"
  | "payments"
  | "time"
  | "contacts"
  | "timeline";

const TABS: { id: ViewerTab; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: "dashboard", icon: ClipboardList },
  { id: "budget", icon: Wallet },
  { id: "payments", icon: CreditCard },
  { id: "time", icon: Clock },
  { id: "contacts", icon: Users },
  { id: "timeline", icon: CalendarRange },
];

// =====================================================================
// Page component
// =====================================================================

export default function PublicViewerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const router = useRouter();
  const t = useTranslations("public.viewer");
  const tNav = useTranslations("nav.items");
  const locale = useLocale() as Locale;

  const [slug, setSlug] = useState<string | null>(null);
  const [data, setData] = useState<ViewerResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [notViewer, setNotViewer] = useState(false);
  const [activeTab, setActiveTab] = useState<ViewerTab>("dashboard");

  // Unwrap params promise (Next.js 15+)
  useEffect(() => {
    params.then((p) => setSlug(p.slug));
  }, [params]);

  // Fetch public project data once we have the slug.
  // NOTE: `loading` is initialized to `true`, so we don't need to set it
  // here. Calling `setLoading(true)` synchronously in the effect body
  // would trigger `react-hooks/set-state-in-effect` — and since the slug
  // never changes after mount (it's resolved once from `params`), we
  // don't need to re-arm the loading flag.
  useEffect(() => {
    if (!slug) return;
    let cancelled = false;
    fetch(`/api/projects/${slug}/public`)
      .then(async (res) => {
        if (cancelled) return null;
        if (res.status === 404) {
          setNotFound(true);
          return null;
        }
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json() as Promise<ViewerResponse>;
      })
      .then((json) => {
        if (cancelled || !json) return;
        // If the project doesn't have public-viewer mode enabled, fall
        // back to the limited public view at /p/[slug].
        if (!json.project.isPublicViewer) {
          setNotViewer(true);
          return;
        }
        setData(json);
      })
      .catch(() => {
        if (cancelled) return;
        setNotFound(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [slug]);

  // Redirect to login if the project isn't public / doesn't exist.
  useEffect(() => {
    if (!notFound || !slug) return;
    const redirectTimer = setTimeout(() => {
      router.push(`/auth/login?callbackUrl=/v/${slug}`);
    }, 400);
    return () => clearTimeout(redirectTimer);
  }, [notFound, router, slug]);

  // Redirect to the limited public view if isPublicViewer is off.
  useEffect(() => {
    if (!notViewer || !slug) return;
    const redirectTimer = setTimeout(() => {
      router.push(`/p/${slug}`);
    }, 400);
    return () => clearTimeout(redirectTimer);
  }, [notViewer, router, slug]);

  // === Loading skeleton ===
  if (loading) {
    return <ViewerSkeleton topBarTitle={t("loading")} />;
  }

  // === Redirect placeholders ===
  if (notFound) {
    return (
      <ViewerRedirect
        title={t("notFound.title")}
        subtitle={t("notFound.redirecting")}
      />
    );
  }
  if (notViewer) {
    return (
      <ViewerRedirect
        title={t("title")}
        subtitle={t("notViewer")}
      />
    );
  }
  if (!data) {
    return (
      <ViewerRedirect
        title={t("title")}
        subtitle={t("loading")}
      />
    );
  }

  const { project, totals, byPhase, timeline, budgetItems, payments, timeEntries, attachments, contacts } = data;
  const hasPII = project.isPublicViewer;

  return (
    <div className="flex min-h-screen flex-col bg-background">
      {/* === Top bar === */}
      <ViewerTopBar
        projectName={project.name}
        readOnlyLabel={t("readOnly")}
        loginLabel={t("login")}
        loginHref={`/auth/login?callbackUrl=/v/${project.slug}`}
      />

      {/* === Body: sidebar (desktop) + content === */}
      <div className="flex flex-1">
        {/* Sidebar — desktop only */}
        <aside className="hidden w-64 shrink-0 border-r border-outline-variant bg-surface-container-low md:block">
          <ViewerSidebar
            activeTab={activeTab}
            onChange={setActiveTab}
            tNav={tNav}
          />
        </aside>

        {/* Content area */}
        <main className="flex-1 overflow-x-hidden">
          {/* Mobile tab strip — replaces the sidebar on small screens */}
          <div className="border-b border-outline-variant bg-surface-container-low md:hidden">
            <div className="flex overflow-x-auto scrollbar-thin">
              {TABS.map((tab) => {
                const Icon = tab.icon;
                const isActive = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    onClick={() => setActiveTab(tab.id)}
                    aria-current={isActive ? "page" : undefined}
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 px-3 py-2.5 type-label font-medium transition-colors border-b-2",
                      isActive
                        ? "border-primary text-primary"
                        : "border-transparent text-on-surface-variant hover:text-on-surface",
                    )}
                  >
                    <Icon className="h-4 w-4" />
                    {tNav(tab.id)}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
            {activeTab === "dashboard" && (
              <DashboardTab
                totals={totals}
                byPhase={byPhase}
                project={project}
                attachments={attachments}
                locale={locale}
              />
            )}
            {activeTab === "budget" && (
              <BudgetTab
                items={budgetItems}
                locale={locale}
                hasPII={hasPII}
              />
            )}
            {activeTab === "payments" && (
              <PaymentsTab
                payments={payments}
                budgetItems={budgetItems}
                locale={locale}
                hasPII={hasPII}
              />
            )}
            {activeTab === "time" && (
              <TimeTab
                timeEntries={timeEntries}
                budgetItems={budgetItems}
                locale={locale}
                hasPII={hasPII}
              />
            )}
            {activeTab === "contacts" && (
              <ContactsTab
                contacts={contacts}
                hasPII={hasPII}
              />
            )}
            {activeTab === "timeline" && (
              <TimelineTab
                items={timeline}
                locale={locale}
              />
            )}
          </div>
        </main>
      </div>
    </div>
  );
}

// =====================================================================
// ViewerTopBar — sticky top bar with logo + project name + read-only
// =====================================================================
function ViewerTopBar({
  projectName,
  readOnlyLabel,
  loginLabel,
  loginHref,
}: {
  projectName: string;
  readOnlyLabel: string;
  loginLabel: string;
  loginHref: string;
}) {
  return (
    <header className="sticky top-0 z-10 border-b border-outline-variant bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/80">
      <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
        {/* Logo + project name */}
        <div className="flex min-w-0 items-center gap-3">
          <Link href="/" className="inline-flex shrink-0 items-center gap-2" aria-label={BRAND.fullName}>
            <img src="/logo.svg" alt="Logo" className="h-8 w-8 rounded-lg" />
          </Link>
          <span className="hidden text-on-surface-variant/40 type-label sm:inline">·</span>
          <span className="truncate type-title-lg font-semibold">{projectName}</span>
        </div>

        {/* Right side — badges + login */}
        <div className="flex shrink-0 items-center gap-2">
          <Badge
            variant="outline"
            className="gap-1.5 border-warning/40 bg-warning-soft text-warning-strong type-label"
          >
            <Lock className="h-3 w-3" />
            {readOnlyLabel}
          </Badge>
          <Button asChild size="sm" className="gap-1.5 rounded-full">
            <Link href={loginHref}>
              <Lock className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{loginLabel}</span>
              <span className="sm:hidden">{loginLabel}</span>
            </Link>
          </Button>
        </div>
      </div>
    </header>
  );
}

// =====================================================================
// ViewerSidebar — left navigation rail (desktop only)
// =====================================================================
function ViewerSidebar({
  activeTab,
  onChange,
  tNav,
}: {
  activeTab: ViewerTab;
  onChange: (tab: ViewerTab) => void;
  tNav: (key: string) => string;
}) {
  return (
    <nav className="flex h-full flex-col">
      <div className="flex-1 overflow-y-auto scrollbar-thin px-2 py-3">
        <div className="px-4 pb-1.5 pt-1 type-overline text-on-surface-variant/70">
          {BRAND.shortName}
        </div>
        <div className="space-y-0.5">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => onChange(tab.id)}
                aria-current={isActive ? "page" : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-full px-4 py-2.5 type-body font-medium transition-all min-h-[44px]",
                  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2",
                  isActive
                    ? "bg-surface-container-high text-on-surface font-semibold"
                    : "text-on-surface-variant hover:bg-surface-container-high",
                )}
              >
                <Icon className={cn("h-5 w-5 shrink-0", isActive && "text-primary")} />
                <span className="type-label">{tNav(tab.id)}</span>
                {isActive && <ChevronRight className="ml-auto h-4 w-4 text-primary" />}
              </button>
            );
          })}
        </div>
      </div>
    </nav>
  );
}

// =====================================================================
// DashboardTab — KPI cards + phase table + external links
// =====================================================================
function DashboardTab({
  totals,
  byPhase,
  project,
  attachments,
  locale,
}: {
  totals: ViewerTotals;
  byPhase: ViewerPhase[];
  project: ViewerProject;
  attachments: ViewerAttachment[];
  locale: Locale;
}) {
  const t = useTranslations("public.viewer");
  const tPhases = useTranslations("public.project.phases");
  const tPhaseLabels = useTranslations("phases");
  const tKpi = useTranslations("public.viewer.kpi");

  const burnRate = totals.burnRate;
  const isFullyDone = totals.itemCount > 0 && totals.completedCount === totals.itemCount;

  return (
    <div className="space-y-6">
      {/* === KPI cards === */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <ViewerKpiCard
          icon={Wallet}
          label={tKpi("planTotal")}
          value={formatCzk(totals.planTotal, locale)}
          accent="primary"
        />
        <ViewerKpiCard
          icon={CreditCard}
          label={tKpi("actualTotal")}
          value={formatCzk(totals.actualTotal, locale)}
          subValue={`${burnRate.toFixed(0)}%`}
          accent={burnRate > 100 ? "danger" : burnRate > 80 ? "warning" : "success"}
        />
        <ViewerKpiCard
          icon={Wallet}
          label={tKpi("remaining")}
          value={formatCzk(totals.remaining, locale)}
          accent="info"
        />
        <ViewerKpiCard
          icon={Clock}
          label={tKpi("hoursTotal")}
          value={formatNumber(totals.hoursTotal, " h", locale)}
          accent="time"
        />
        <ViewerKpiCard
          icon={CheckCircle2}
          label={tKpi("completedCount")}
          value={`${totals.completedCount}/${totals.itemCount}`}
          accent={isFullyDone ? "success" : "info"}
        />
      </div>

      {/* === Phase table === */}
      <Card>
        <CardHeader>
          <CardTitle className="type-title-lg">{tPhases("title")}</CardTitle>
          <CardDescription>{tPhases("description")}</CardDescription>
        </CardHeader>
        <CardContent className="p-0">
          <div className="overflow-x-auto scrollbar-thin">
            <table className="w-full type-body">
              <thead>
                <tr className="border-b border-outline-variant bg-surface-container-low">
                  <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{tPhases("column.phase")}</th>
                  <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{tPhases("column.items")}</th>
                  <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{tPhases("column.plan")}</th>
                  <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{tPhases("column.actual")}</th>
                  <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{tPhases("column.hours")}</th>
                  <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{tPhases("column.burn")}</th>
                  <th className="px-4 py-3 text-center font-medium text-on-surface-variant type-label">{tPhases("column.status")}</th>
                </tr>
              </thead>
              <tbody>
                {byPhase.length === 0 ? (
                  <tr>
                    <td colSpan={7} className="px-4 py-8 text-center text-muted-foreground">
                      {tPhases("empty")}
                    </td>
                  </tr>
                ) : (
                  byPhase.map((p) => {
                    const burn = p.plan > 0 ? (p.actual / p.plan) * 100 : 0;
                    const burnCls = burn > 100 ? "text-danger" : burn > 80 ? "text-warning" : "text-success";
                    const allDone = p.count > 0 && p.completedCount === p.count;
                    const phaseId: PhaseId = normalizePhase(p.phase);
                    return (
                      <tr key={p.phase} className="border-b border-outline-variant">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className={cn("h-2.5 w-2.5 shrink-0 rounded-full", PHASE_DOT_COLORS[phaseId] ?? "bg-muted-foreground")} />
                            <span className="font-medium">{tPhaseLabels(phaseId)}</span>
                            {allDone && <CheckCircle2 className="h-4 w-4 text-success" />}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">
                          {p.completedCount}/{p.count}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-on-surface-variant">{formatCzk(p.plan, locale)}</td>
                        <td className={cn("px-4 py-3 text-right font-semibold tabular-nums", burn > 100 && "text-danger")}>
                          {formatCzk(p.actual, locale)}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums">{formatNumber(p.hours, " h", locale)}</td>
                        <td className={cn("px-4 py-3 text-right font-semibold tabular-nums", burnCls)}>
                          {burn.toFixed(0)}%
                        </td>
                        <td className="px-4 py-3 text-center">
                          {allDone ? (
                            <Badge variant="secondary" className="bg-success-soft text-success-strong">{tPhases("status.done")}</Badge>
                          ) : p.inProgress ? (
                            <Badge variant="secondary" className="bg-info-soft text-info-strong">{tPhases("status.inProgress")}</Badge>
                          ) : p.startingSoon ? (
                            <Badge variant="secondary" className="bg-warning-soft text-warning-strong">{tPhases("status.soon")}</Badge>
                          ) : (
                            <Badge variant="secondary" className="bg-muted text-muted-foreground">{tPhases("status.waiting")}</Badge>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* === External links === */}
      {(project.studyUrl || project.documentationUrl || project.mapUrl || attachments.length > 0) && (
        <Card>
          <CardHeader>
            <CardTitle className="type-title-lg">{t("title")}</CardTitle>
            <CardDescription>{project.description ?? project.address ?? ""}</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {project.studyUrl && (
                <ExternalLinkButton href={project.studyUrl} type="study" />
              )}
              {project.documentationUrl && (
                <ExternalLinkButton href={project.documentationUrl} type="documentation" />
              )}
              {project.mapUrl && (
                <ExternalLinkButton href={project.mapUrl} type="map" />
              )}
              {attachments.map((att) => {
                const knownTypes = [
                  "study", "documentation", "map", "kitchen_layout",
                  "bathroom_layout", "electrical_layout", "plumbing_waste",
                  "plumbing_water", "data_layout", "heating_layout", "other",
                ] as const;
                const type = (knownTypes as readonly string[]).includes(att.category)
                  ? (att.category as (typeof knownTypes)[number])
                  : "other";
                return (
                  <ExternalLinkButton
                    key={att.id}
                    href={att.url}
                    type={type}
                    label={att.label || att.category}
                  />
                );
              })}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

// =====================================================================
// BudgetTab — table grouped by category (read-only)
// =====================================================================
function BudgetTab({
  items,
  locale,
  hasPII,
}: {
  items: ViewerBudgetItem[];
  locale: Locale;
  hasPII: boolean;
}) {
  const t = useTranslations("public.viewer.budget");
  const tPhases = useTranslations("phases");

  // Top-level items only — children (parentId !== null) skipped to
  // avoid double-counting (matches the budget tab convention).
  const topLevel = items.filter((it) => !it.parentId);

  // Group by category preserving first-seen order.
  const grouped: { category: string; items: ViewerBudgetItem[] }[] = [];
  const seen = new Set<string>();
  for (const it of topLevel) {
    const cat = it.category || "—";
    if (!seen.has(cat)) {
      seen.add(cat);
      grouped.push({ category: cat, items: [] });
    }
    grouped[grouped.length - 1].items.push(it);
  }

  const colCount = hasPII ? 6 : 5;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="type-title-lg">{t("title")}</CardTitle>
        <CardDescription>
          {items.length} {items.length === 1 ? "item" : "items"}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full type-body">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low">
                <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.item")}</th>
                <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.phase")}</th>
                <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{t("column.plan")}</th>
                <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{t("column.actual")}</th>
                <th className="px-4 py-3 text-center font-medium text-on-surface-variant type-label">{t("column.status")}</th>
                {hasPII && (
                  <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.contact")}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {grouped.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="px-4 py-8 text-center text-muted-foreground">
                    {t("empty")}
                  </td>
                </tr>
              ) : (
                grouped.map((group) => (
                  <Fragment key={group.category}>
                    {/* Category section header */}
                    <tr className="border-b border-outline-variant bg-surface-container-lowest">
                      <td
                        colSpan={colCount}
                        className="px-4 py-2 type-overline text-on-surface-variant"
                      >
                        {group.category}
                      </td>
                    </tr>
                    {group.items.map((it) => {
                      const phaseId: PhaseId = normalizePhase(it.phase);
                      const name = it.subcategory || it.element || it.category || "—";
                      const plan = it.planCostConverted ?? it.planCost;
                      let statusIcon: React.ReactNode;
                      if (it.rejected) {
                        statusIcon = <XCircle className="h-4 w-4 text-danger" />;
                      } else if (it.completed) {
                        statusIcon = <CheckCircle2 className="h-4 w-4 text-success" />;
                      } else {
                        statusIcon = <Circle className="h-4 w-4 text-muted-foreground" />;
                      }
                      return (
                        <tr key={it.id} className="border-b border-outline-variant">
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span className="font-medium">{name}</span>
                              {it.required && (
                                <Badge variant="outline" className="type-label-sm text-muted-foreground">
                                  ★
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="px-4 py-3">
                            <div className="flex items-center gap-2">
                              <span
                                className={cn(
                                  "h-2.5 w-2.5 shrink-0 rounded-full",
                                  PHASE_DOT_COLORS[phaseId] ?? "bg-muted-foreground",
                                )}
                              />
                              <span className="text-on-surface-variant">{tPhases(phaseId)}</span>
                            </div>
                          </td>
                          <td className="px-4 py-3 text-right tabular-nums text-on-surface-variant">
                            {plan === null || plan === undefined ? "—" : formatCzk(plan, locale)}
                          </td>
                          <td className="px-4 py-3 text-right font-semibold tabular-nums">
                            {formatCzk(it.actualCost, locale)}
                          </td>
                          <td className="px-4 py-3 text-center">{statusIcon}</td>
                          {hasPII && (
                            <td className="px-4 py-3 text-on-surface-variant">
                              {it.contact?.name ?? "—"}
                            </td>
                          )}
                        </tr>
                      );
                    })}
                  </Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

// =====================================================================
// PaymentsTab — read-only payments table
// =====================================================================
function PaymentsTab({
  payments,
  budgetItems,
  locale,
  hasPII,
}: {
  payments: ViewerPayment[];
  budgetItems: ViewerBudgetItem[];
  locale: Locale;
  hasPII: boolean;
}) {
  const t = useTranslations("public.viewer.payments");
  const tPayTypes = useTranslations("paymentTypes");

  // Build a quick lookup for budget item names by ID.
  const budgetItemMap = new Map(budgetItems.map((bi) => [bi.id, bi]));

  // Group installment payments under their parent (if any). When a
  // payment has `installmentOf`, we render it indented under the
  // parent payment.
  const parents = payments.filter((p) => !p.installmentOf);
  const childrenByParent = new Map<string, ViewerPayment[]>();
  for (const p of payments) {
    if (p.installmentOf) {
      const list = childrenByParent.get(p.installmentOf) ?? [];
      list.push(p);
      childrenByParent.set(p.installmentOf, list);
    }
  }

  const colCount = hasPII ? 6 : 4;

  const renderRow = (p: ViewerPayment, indent: boolean) => {
    const bi = budgetItemMap.get(p.budgetItemId);
    const biLabel = bi
      ? (bi.subcategory || bi.element || bi.category || "—")
      : "—";
    const typeLabel = safeTypeLabel(p.type, tPayTypes);
    const amount = p.amountConverted ?? p.amount;
    return (
      <tr key={p.id} className={cn("border-b border-outline-variant", indent && "bg-surface-container-lowest")}>
        <td className="px-4 py-3 tabular-nums text-on-surface-variant">
          <span className={cn(indent && "pl-4 inline-block")}>{formatDate(p.date, undefined, locale)}</span>
        </td>
        <td className="px-4 py-3">
          <span className="text-on-surface-variant">{biLabel}</span>
          {indent && (
            <Badge variant="outline" className="ml-2 type-label-sm text-muted-foreground">
              {t("installment")}
            </Badge>
          )}
        </td>
        <td className="px-4 py-3">
          <span className="text-on-surface-variant">{typeLabel}</span>
        </td>
        {hasPII && (
          <td className="px-4 py-3 text-on-surface-variant">
            {p.vendor || (p.contact?.name ?? "—")}
          </td>
        )}
        <td className="px-4 py-3 text-right font-semibold tabular-nums">
          {formatCzk(amount, locale)}
        </td>
        {hasPII && (
          <td className="px-4 py-3 text-on-surface-variant">
            {p.invoiceNumber || (p.invoiceUrl ? "🔗" : "—")}
          </td>
        )}
      </tr>
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="type-title-lg">{t("title")}</CardTitle>
        <CardDescription>
          {payments.length} {payments.length === 1 ? "payment" : "payments"}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full type-body">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low">
                <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.date")}</th>
                <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.budgetItem")}</th>
                <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.type")}</th>
                {hasPII && (
                  <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.vendor")}</th>
                )}
                <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{t("column.amount")}</th>
                {hasPII && (
                  <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.invoice")}</th>
                )}
              </tr>
            </thead>
            <tbody>
              {payments.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="px-4 py-8 text-center text-muted-foreground">
                    {t("empty")}
                  </td>
                </tr>
              ) : (
                parents.flatMap((p) => {
                  const children = childrenByParent.get(p.id) ?? [];
                  return [renderRow(p, false), ...children.map((c) => renderRow(c, true))];
                })
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

// =====================================================================
// TimeTab — read-only time entries table with total hours
// =====================================================================
function TimeTab({
  timeEntries,
  budgetItems,
  locale,
  hasPII,
}: {
  timeEntries: ViewerTimeEntry[];
  budgetItems: ViewerBudgetItem[];
  locale: Locale;
  hasPII: boolean;
}) {
  const t = useTranslations("public.viewer.time");

  const budgetItemMap = new Map(budgetItems.map((bi) => [bi.id, bi]));
  const totalHours = timeEntries.reduce((sum, te) => sum + (te.hours ?? 0), 0);
  const colCount = hasPII ? 5 : 4;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="type-title-lg">{t("title")}</CardTitle>
        <CardDescription>
          {timeEntries.length} {timeEntries.length === 1 ? "entry" : "entries"}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto scrollbar-thin">
          <table className="w-full type-body">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low">
                <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.date")}</th>
                {hasPII && (
                  <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.worker")}</th>
                )}
                <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{t("column.hours")}</th>
                <th className="px-4 py-3 text-right font-medium text-on-surface-variant type-label">{t("column.workerCount")}</th>
                <th className="px-4 py-3 text-left font-medium text-on-surface-variant type-label">{t("column.budgetItem")}</th>
              </tr>
            </thead>
            <tbody>
              {timeEntries.length === 0 ? (
                <tr>
                  <td colSpan={colCount} className="px-4 py-8 text-center text-muted-foreground">
                    {t("empty")}
                  </td>
                </tr>
              ) : (
                timeEntries.map((te) => {
                  const bi = budgetItemMap.get(te.budgetItemId);
                  const biLabel = bi
                    ? (bi.subcategory || bi.element || bi.category || "—")
                    : "—";
                  return (
                    <tr key={te.id} className="border-b border-outline-variant">
                      <td className="px-4 py-3 tabular-nums text-on-surface-variant">
                        {formatDate(te.date, undefined, locale)}
                      </td>
                      {hasPII && (
                        <td className="px-4 py-3 text-on-surface-variant">
                          {te.workerName ?? "—"}
                        </td>
                      )}
                      <td className="px-4 py-3 text-right font-semibold tabular-nums">
                        {formatNumber(te.hours, " h", locale)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-on-surface-variant">
                        {te.workerCount}
                      </td>
                      <td className="px-4 py-3 text-on-surface-variant">{biLabel}</td>
                    </tr>
                  );
                })
              )}
              {/* Total row */}
              {timeEntries.length > 0 && (
                <tr className="bg-surface-container-low font-semibold">
                  <td className="px-4 py-3" colSpan={hasPII ? 2 : 1}>
                    {t("total")}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums">
                    {formatNumber(totalHours, " h", locale)}
                  </td>
                  <td className="px-4 py-3" colSpan={2} />
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

// =====================================================================
// ContactsTab — read-only contact cards (only shown when PII available)
// =====================================================================
function ContactsTab({
  contacts,
  hasPII,
}: {
  contacts?: ViewerContact[];
  hasPII: boolean;
}) {
  const t = useTranslations("public.viewer.contacts");
  const tContactTypes = useTranslations("contactTypes");

  // When the API didn't return contacts (project not in viewer mode),
  // show an empty state.
  if (!hasPII || !contacts || contacts.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle className="type-title-lg">{t("title")}</CardTitle>
        </CardHeader>
        <CardContent>
          <p className="py-8 text-center text-muted-foreground type-body">{t("empty")}</p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex items-baseline justify-between">
        <h2 className="type-title-lg font-semibold">{t("title")}</h2>
        <span className="type-label text-muted-foreground">
          {contacts.length} {contacts.length === 1 ? "contact" : "contacts"}
        </span>
      </div>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {contacts.map((c) => {
          const typeLabel = safeTypeLabel(c.type, tContactTypes);
          return (
            <Card key={c.id} className="border-outline-variant">
              <CardContent className="space-y-3 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="type-title truncate font-semibold">{c.name}</p>
                    {c.role && (
                      <p className="type-label truncate text-muted-foreground">{c.role}</p>
                    )}
                  </div>
                  <Badge variant="outline" className="shrink-0 type-label text-on-surface-variant">
                    {typeLabel}
                  </Badge>
                </div>

                <dl className="space-y-1 type-body">
                  {c.phone && (
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <span className="type-label w-20 shrink-0 text-muted-foreground">{t("field.phone")}</span>
                      <span className="tabular-nums">{c.phone}</span>
                    </div>
                  )}
                  {c.email && (
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <span className="type-label w-20 shrink-0 text-muted-foreground">{t("field.email")}</span>
                      <span className="truncate">{c.email}</span>
                    </div>
                  )}
                  {c.company && (
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <span className="type-label w-20 shrink-0 text-muted-foreground">{t("field.company")}</span>
                      <span className="truncate">{c.company}</span>
                    </div>
                  )}
                  {c.ico && (
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <span className="type-label w-20 shrink-0 text-muted-foreground">{t("field.ico")}</span>
                      <span className="tabular-nums">{c.ico}</span>
                    </div>
                  )}
                  {c.dic && (
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <span className="type-label w-20 shrink-0 text-muted-foreground">{t("field.dic")}</span>
                      <span className="tabular-nums">{c.dic}</span>
                    </div>
                  )}
                  {c.website && (
                    <div className="flex items-center gap-2 text-on-surface-variant">
                      <span className="type-label w-20 shrink-0 text-muted-foreground">{t("field.website")}</span>
                      <a
                        href={c.website}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="truncate text-primary hover:underline"
                      >
                        {c.website}
                      </a>
                    </div>
                  )}
                </dl>

                {c.persons && c.persons.length > 0 && (
                  <div className="border-t border-outline-variant pt-2">
                    <p className="type-overline text-on-surface-variant">{t("field.persons")}</p>
                    <ul className="mt-1 space-y-0.5 type-body">
                      {c.persons.map((person) => (
                        <li key={person.id} className="text-on-surface-variant">
                          <span className="font-medium text-on-surface">
                            {person.firstName} {person.lastName}
                          </span>
                          {person.phone && <span className="ml-2 tabular-nums text-muted-foreground">{person.phone}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

// =====================================================================
// TimelineTab — simplified list (no Gantt, no drag/resize)
// =====================================================================
function TimelineTab({
  items,
  locale,
}: {
  items: ViewerTimelineItem[];
  locale: Locale;
}) {
  const t = useTranslations("public.viewer.timeline");
  const tPhases = useTranslations("phases");

  // Sort by dateFrom ascending (nulls last) — purely read-only.
  const sorted = [...items].sort((a, b) => {
    if (!a.dateFrom && !b.dateFrom) return 0;
    if (!a.dateFrom) return 1;
    if (!b.dateFrom) return -1;
    return new Date(a.dateFrom).getTime() - new Date(b.dateFrom).getTime();
  });

  return (
    <Card>
      <CardHeader>
        <CardTitle className="type-title-lg">{t("title")}</CardTitle>
        <CardDescription>
          {sorted.length} {sorted.length === 1 ? "item" : "items"}
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {sorted.length === 0 ? (
          <p className="px-4 py-8 text-center text-muted-foreground type-body">{t("empty")}</p>
        ) : (
          <ul className="divide-y divide-outline-variant">
            {sorted.map((item) => {
              const phaseId: PhaseId = normalizePhase(item.phase);
              const name = item.subcategory || item.element || item.category || "—";
              const from = item.dateFrom ? formatDate(item.dateFrom, undefined, locale) : "—";
              const to = item.dateTo ? formatDate(item.dateTo, undefined, locale) : from;
              const dateRange = from === to ? from : `${from} – ${to}`;
              let statusIcon: React.ReactNode;
              if (item.rejected) {
                statusIcon = <XCircle className="h-4 w-4 text-danger" />;
              } else if (item.completed) {
                statusIcon = <CheckCircle2 className="h-4 w-4 text-success" />;
              } else {
                statusIcon = <Circle className="h-4 w-4 text-muted-foreground" />;
              }
              return (
                <li key={item.id} className="flex items-start gap-3 px-4 py-3">
                  <span
                    className={cn(
                      "mt-1 h-2.5 w-2.5 shrink-0 rounded-full",
                      PHASE_DOT_COLORS[phaseId] ?? "bg-muted-foreground",
                    )}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{name}</span>
                      {item.parentSubcategory && (
                        <span className="type-label text-muted-foreground">
                          ↳ {item.parentSubcategory}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 type-label text-on-surface-variant">
                      <span className="tabular-nums">{dateRange}</span>
                      <Badge
                        variant="outline"
                        className={cn("type-label-sm", PHASE_COLORS[phaseId])}
                      >
                        {tPhases(phaseId)}
                      </Badge>
                      {item.planDays != null && item.planDays > 0 && (
                        <span className="text-muted-foreground">
                          {item.planDays} d
                        </span>
                      )}
                    </div>
                  </div>
                  <span className="shrink-0">{statusIcon}</span>
                </li>
              );
            })}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}

// =====================================================================
// ViewerKpiCard — presentational KPI card
// =====================================================================
type AccentColor = "primary" | "success" | "warning" | "danger" | "info" | "time";

const ACCENT_BG: Record<AccentColor, string> = {
  primary: "bg-primary/10",
  success: "bg-success/10",
  warning: "bg-warning/10",
  danger: "bg-danger/10",
  info: "bg-info/10",
  time: "bg-time/10",
};

const ACCENT_TEXT: Record<AccentColor, string> = {
  primary: "text-primary",
  success: "text-success",
  warning: "text-warning",
  danger: "text-danger",
  info: "text-info",
  time: "text-time",
};

function ViewerKpiCard({
  icon: Icon,
  label,
  value,
  subValue,
  accent,
}: {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  value: string;
  subValue?: string;
  accent: AccentColor;
}) {
  return (
    <Card className="border-outline-variant">
      <CardContent className="p-4">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 space-y-1">
            <p className="type-overline text-on-surface-variant">{label}</p>
            <p className="type-display tracking-tight truncate">{value}</p>
            {subValue && (
              <p className="type-label text-muted-foreground">{subValue}</p>
            )}
          </div>
          <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-xl", ACCENT_BG[accent])}>
            <Icon className={cn("h-5 w-5", ACCENT_TEXT[accent])} />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

// =====================================================================
// ViewerSkeleton — loading placeholder
// =====================================================================
function ViewerSkeleton({ topBarTitle }: { topBarTitle: string }) {
  return (
    <div className="flex min-h-screen flex-col bg-background">
      <header className="sticky top-0 z-10 border-b border-outline-variant bg-background/95 backdrop-blur">
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <Skeleton className="h-8 w-8 rounded-lg" />
            <Skeleton className="h-5 w-48" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-6 w-24 rounded-full" />
            <Skeleton className="h-8 w-24 rounded-full" />
          </div>
        </div>
      </header>
      <div className="flex flex-1">
        <aside className="hidden w-64 shrink-0 border-r border-outline-variant bg-surface-container-low md:block">
          <div className="space-y-2 p-3">
            <Skeleton className="h-4 w-20" />
            {Array.from({ length: 6 }).map((_, i) => (
              <Skeleton key={i} className="h-10 w-full rounded-full" />
            ))}
          </div>
        </aside>
        <main className="flex-1">
          <div className="mx-auto max-w-6xl px-4 py-6 sm:px-6 lg:px-8">
            <p className="type-label mb-4 text-muted-foreground">{topBarTitle}</p>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
              {Array.from({ length: 5 }).map((_, i) => (
                <Skeleton key={i} className="h-28" />
              ))}
            </div>
            <Skeleton className="mt-6 h-72" />
          </div>
        </main>
      </div>
    </div>
  );
}

// =====================================================================
// ViewerRedirect — minimal placeholder shown while redirecting
// =====================================================================
function ViewerRedirect({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-background px-6 text-center">
      <Lock className="h-10 w-10 text-muted-foreground" />
      <p className="type-title-lg font-medium">{title}</p>
      <p className="type-body text-muted-foreground">{subtitle}</p>
    </div>
  );
}

// =====================================================================
// Helpers
// =====================================================================

// Safely call `t(type)` — returns the raw type string when the key
// isn't in the bundle (defensive: the API stores free-form strings).
function safeTypeLabel(
  type: string,
  t: (key: string) => string,
): string {
  try {
    const label = t(type);
    return label || type;
  } catch {
    return type;
  }
}
