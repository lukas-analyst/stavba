"use client";

import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";

// ===== Server-side cache invalidation =====
// After a mutation succeeds on the client, we also bust the server-side
// Next.js cache (unstable_cache + revalidateTag) so the next dashboard
// fetch returns fresh data instead of the stale 60-second-cached response.
//
// Tags are fixed strings ("dashboards", "spending-trends", "projects")
// because Next.js's unstable_cache requires static tag strings.
//
// This is fire-and-forget — we don't await it and don't surface errors to
// the user (the React Query client-side cache is invalidated separately
// and will trigger a refetch regardless).
//
// Per-project tags: each tag is suffixed with `:${projectId}` so that
// a mutation on project A only invalidates project A's cache, not all
// projects globally. The /api/revalidate endpoint accepts any tag
// string that starts with a known prefix.
export function bustServerCache(projectId: string, tags: string[] = ["dashboards"]): Promise<void> {
  if (typeof window === "undefined") return Promise.resolve(); // server-side no-op
  return fetch("/api/revalidate", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ tags }),
    keepalive: true, // survives page navigation
  })
    .then(() => {
      // Server cache busted — caller can now safely refetch.
    })
    .catch(() => {
      // Silent — server cache will expire via TTL (60s) anyway.
    });
}

// ===== Types =====
export type Project = {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  description: string | null;
  starred: boolean;
  isPublic: boolean;
  ownerId: string;
  status: string;
  currency: string;
  totalBudget: number;
  startDate: string | null;
  endDate: string | null;
  categoryOrder: string | null;
  notes: string | null;
  // Volitelná metadata o nemovitosti (Task ID: project-metadata)
  fullAddress: string | null;
  mapUrl: string | null;
  heatLoss: number | null;
  energyRating: string | null;
  floorArea: number | null;
  floors: number | null;
  propertyNote: string | null;
  createdAt: string;
  updatedAt: string;
  _count?: { budgetItems: number; contacts: number };
  stats?: {
    planTotal: number;
    actualTotal: number;
    remaining: number;
    burnRate: number;
    hoursTotal: number;
    daysPlanned: number;
    itemCount: number;
  };
};

// Project member — returned by GET /api/projects/[id]/members.
// Used by the sidebar + project-management tab to compute the current
// user's role within the selected project (viewer / editor / owner).
export type ProjectMember = {
  id: string;
  role: string;
  createdAt: string;
  updatedAt: string;
  user: {
    id: string;
    name: string | null;
    email: string;
    image: string | null;
  };
};

export type ProjectMembersResponse = {
  owner: { id: string; name: string | null; email: string; image: string | null };
  members: ProjectMember[];
};

export type BudgetItem = {
  id: string;
  projectId: string;
  category: string;
  subcategory: string | null;
  element: string | null;
  phase: string;
  required: boolean;
  completed: boolean;
  rejected: boolean;
  note: string | null;
  unitPrice: string | null;
  parentId: string | null;
  dependsOnId: string | null;
  planCost: number | null;
  // Currency of the planned cost (ISO 4217). Null/undefined = project's default currency.
  // When set (foreign currency), `planCostConverted` holds the converted amount
  // in the project's default currency.
  planCostCurrency?: string | null;
  planCostConverted?: number | null;
  flexibilityPercent: number | null;
  planDays: number | null;
  dateFrom: string | null;
  dateTo: string | null;
  actualCost: number;
  actualHours: number;
  subsidyEligible: boolean;
  subsidyAmount: number | null;
  // FK to Contact — primary contact assigned to this item/task (nullable).
  // Present (non-undefined) when the budget GET endpoint includes contact.
  contactId: string | null;
  contact?: { id: string; name: string; role: string | null; phone: string | null } | null;
  sortOrder: number;
  // Server-side creation timestamp (ISO string) — the budget GET endpoint
  // returns it and the optimistic reorder cache sorts by it.
  createdAt: string;
  _count?: { payments: number; timeEntries: number; comments: number };
  // External hyperlinks (1:N) — present when the budget GET endpoint
  // includes them. Ordered by sortOrder.
  links?: BudgetItemLink[];
  children?: BudgetItem[];
};

/// External hyperlink attached to a budget item or task.
/// `label` is the human-readable name shown in the UI; `url` is the raw
/// absolute URL persisted in the DB and opened in a new tab on click.
export type BudgetItemLink = {
  id: string;
  label: string;
  url: string;
  sortOrder: number;
};

/// Incoming links payload for PATCH /api/budget-items/[id]. `id` and
/// `sortOrder` are optional because the server deletes and recreates the
/// whole link list on every write (see linkSchema in the PATCH route).
export type BudgetItemLinkInput = {
  id?: string;
  label: string;
  url: string;
  sortOrder?: number;
};

/** PATCH payload shape — BudgetItem fields, but `links` accepts the looser input form. */
export type BudgetItemPatchData = Omit<Partial<BudgetItem>, "links"> & {
  links?: BudgetItemLinkInput[];
};

export type ContactPerson = {
  id: string;
  contactId: string;
  firstName: string;
  lastName: string;
  phone: string | null;
  email: string | null;
  role: string | null;
  sortOrder: number;
};

export type Contact = {
  id: string;
  projectId: string;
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
  _count?: { timeEntries: number; payments: number };
  // Associated persons (1:N) — present when the contacts GET endpoint
  // includes them. Ordered by sortOrder.
  persons?: ContactPerson[];
};

export type Payment = {
  id: string;
  budgetItemId: string;
  contactId: string | null;
  amount: number;
  // Currency of the payment (ISO 4217). Null/undefined = project's default currency.
  // When set (foreign currency), `amountConverted` holds the converted amount
  // in the project's default currency (computed at save time using the ČNB rate
  // for the payment date).
  currency?: string | null;
  amountConverted?: number;
  exchangeRateUsed?: number | null;
  invoiceTotal: number | null;
  installmentOf: string | null;
  vatRate: number | null;
  vatAmount: number | null;
  date: string;
  type: string;
  vendor: string | null;
  invoiceNumber: string | null;
  invoiceUrl: string | null;
  description: string | null;
  // Recurring payment support — see `src/lib/recurring.ts`.
  //   recurringInterval  — "weekly" | "monthly" | "quarterly" | "yearly" | null
  //                        When set, this row is a recurring "template".
  //   recurringNextDate  — ISO date string of the next auto-clone. Null when
  //                        this row is NOT a recurring template.
  //   recurringParentId  — ID of the recurring template this row was auto-
  //                        cloned from. Null for manually-created payments.
  recurringInterval?: string | null;
  recurringNextDate?: string | null;
  recurringParentId?: string | null;
  budgetItem?: { id: string; category: string; subcategory: string | null };
  contact?: { id: string; name: string; type: string } | null;
};

export type TimeEntry = {
  id: string;
  budgetItemId: string;
  contactId: string | null;
  workerName: string;
  workerType: string;
  date: string;
  dateTo: string | null;
  hours: number;
  workerCount: number;
  description: string | null;
  budgetItem?: { id: string; category: string; subcategory: string | null };
  contact?: { id: string; name: string; type: string } | null;
};

// Re-export shared API types (so existing imports keep working).
// The actual type definitions live in `./api-types` to avoid circular
// imports with the server-side cache module.
export type { AlertItem, DashboardProject, DashboardData } from "./api-types";

// Local alias so the `Dashboard` type name stays the same for existing code.
import type { DashboardData } from "./api-types";
export type Dashboard = DashboardData;

// ===== Projects =====
export function useProjects() {
  return useQuery<Project[]>({
    queryKey: ["projects"],
    staleTime: 60 * 1000, // 60s — projects list rarely changes
    queryFn: async () => {
      const res = await fetch("/api/projects");
      if (!res.ok) throw new Error("Failed to load projects");
      return res.json();
    },
  });
}

// Fetch members + owner of a single project.
//
// Used by the sidebar (`AppSidebar`) and the project-management tab to
// compute the current user's role within the selected project so the UI
// can show / hide role-gated affordances (Telemetry tab, delete-project
// button, etc.). Cached for 30s — members rarely change while the user
// is actively navigating.
export function useProjectMembers(projectId: string | null) {
  return useQuery<ProjectMembersResponse>({
    queryKey: ["members", projectId],
    staleTime: 30 * 1000,
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/members`);
      if (!res.ok) throw new Error("Failed to load members");
      return res.json();
    },
    enabled: !!projectId,
  });
}

export function useCreateProject() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<Project>) => {
      const res = await fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create project");
      }
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useCreateProjectFromTemplate() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: {
      name: string;
      address?: string;
      description?: string;
      templateType: string;
      scope?: string;
      startDate?: string;
      endDate?: string;
    }) => {
      const res = await fetch("/api/projects/from-template", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create project from template");
      }
      return res.json();
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ["projects"] }),
  });
}

export function useUpdateProject(id: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: async (data: Partial<Project>) => {
      // Cancel outgoing refetches so they don't overwrite our optimistic update
      await qc.cancelQueries({ queryKey: ["projects"] });
      // Snapshot previous value for rollback
      const previousProjects = qc.getQueryData<Project[]>(["projects"]);
      // Optimistically update the matching project in the list cache
      qc.setQueryData<Project[]>(["projects"], (old) =>
        old?.map((p) => (p.id === id ? { ...p, ...data } : p))
      );
      return { previousProjects };
    },
    onError: (_err, _vars, context) => {
      // Rollback to the snapshot on failure
      if (context?.previousProjects) {
        qc.setQueryData(["projects"], context.previousProjects);
      }
    },
    onSettled: () => {
      bustServerCache(id).then(() => {
        qc.invalidateQueries({ queryKey: ["projects"] });
        qc.invalidateQueries({ queryKey: ["project", id] });
        qc.invalidateQueries({ queryKey: ["dashboard", id] });
      });
    },
    mutationFn: async (data: Partial<Project>) => {
      const res = await fetch(`/api/projects/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update project");
      }
      const updated = await res.json();
      // If slug changed (name was updated), update the browser URL
      // to reflect the new slug — no page reload needed.
      if (updated.slug && typeof window !== "undefined") {
        const url = new URL(window.location.href);
        const currentProjectParam = url.searchParams.get("project");
        if (currentProjectParam && currentProjectParam !== updated.slug) {
          url.searchParams.set("project", updated.slug);
          window.history.replaceState({}, "", url.toString());
        }
      }
      return updated;
    },
  });
}

// ===== Budget Items =====
export function useBudgetItems(projectId: string | null) {
  return useQuery<BudgetItem[]>({
    queryKey: ["budget", projectId],
    staleTime: 15 * 1000, // 15s — user edits budget often
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/budget`);
      if (!res.ok) throw new Error("Failed to load budget");
      return res.json();
    },
    enabled: !!projectId,
  });
}

export function useCreateBudgetItem(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    // BudgetItemPatchData (not Partial<BudgetItem>) — `links` accepts the
    // looser input form (id/sortOrder optional; server recreates the list).
    mutationFn: async (data: BudgetItemPatchData) => {
      const res = await fetch(`/api/projects/${projectId}/budget`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create budget item");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "budgets"]).then(() => {
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

export function useUpdateBudgetItem(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: async ({ id, data }) => {
      // Cancel outgoing refetches so they don't overwrite our optimistic update
      await qc.cancelQueries({ queryKey: ["budget", projectId] });
      await qc.cancelQueries({ queryKey: ["dashboard", projectId] });
      // Snapshot previous values for rollback
      const previousItems = qc.getQueryData<BudgetItem[]>(["budget", projectId]);
      const previousDashboard = qc.getQueryData<Dashboard>(["dashboard", projectId]);
      // Optimistically update the matching item in the budget cache.
      // `links` is intentionally NOT merged — the server deletes and
      // recreates the whole list, and the refetch triggered by invalidation
      // brings the authoritative values right after.
      qc.setQueryData<BudgetItem[]>(["budget", projectId], (old) => {
        if (!old) return old;
        return old.map((item) => {
          if (item.id !== id) return item;
          // Destructure so `links` is truly dropped (spreading a plain rest
          // would overwrite item.links with the looser input type).
          const { links: _links, ...rest } = data;
          return { ...item, ...rest };
        });
      });
      // Optimistically update the matching item in the dashboard timeline cache.
      // Timeline tab reads from `useDashboard`, not `useBudgetItems`, so without
      // this, drag/resize would show a 5s delay before the bar moves to its
      // new position (server-side cache TTL + revalidate round-trip).
      if (previousDashboard && (data.dateFrom !== undefined || data.dateTo !== undefined)) {
        qc.setQueryData<Dashboard>(["dashboard", projectId], (old) => {
          if (!old) return old;
          return {
            ...old,
            timeline: old.timeline.map((item) =>
              item.id === id
                ? {
                    ...item,
                    dateFrom: data.dateFrom !== undefined ? (data.dateFrom as string | null) : item.dateFrom,
                    dateTo: data.dateTo !== undefined ? (data.dateTo as string | null) : item.dateTo,
                  }
                : item
            ),
          };
        });
      }
      return { previousItems, previousDashboard };
    },
    onError: (_err, _vars, context) => {
      // Rollback to the snapshot on failure
      if (context?.previousItems) {
        qc.setQueryData(["budget", projectId], context.previousItems);
      }
      if (context?.previousDashboard) {
        qc.setQueryData(["dashboard", projectId], context.previousDashboard);
      }
    },
    onSettled: () => {
      // CRITICAL: bust the server cache BEFORE invalidating client queries.
      // If we invalidate first, the client refetch hits the server before
      // the cache is busted → returns STALE data → timeline shows "no items
      // with dates" until the next manual refresh. Awaiting the bust ensures
      // the refetch gets fresh data.
      bustServerCache(projectId, ["dashboards", "budgets"]).then(() => {
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
    mutationFn: async ({ id, data }: { id: string; data: BudgetItemPatchData }) => {
      const res = await fetch(`/api/budget-items/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update budget item");
      }
      return res.json();
    },
  });
}

export function useDeleteBudgetItem(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/budget-items/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete budget item");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "budgets"]).then(() => {
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

export function useDuplicateBudgetItem(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/budget-items/${id}/duplicate`, { method: "POST" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to duplicate budget item");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "budgets"]).then(() => {
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

// Reorder items and/or categories
export function useReorder(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: async (data: {
      items?: { id: string; sortOrder: number }[];
      categoryOrder?: string[];
    }) => {
      // Snapshot both caches for rollback
      const previousItems = qc.getQueryData<BudgetItem[]>(["budget", projectId]);
      const previousProjects = qc.getQueryData<Project[]>(["projects"]);

      // Cancel any outgoing refetches so they don't overwrite our optimistic state.
      await qc.cancelQueries({ queryKey: ["budget", projectId] });
      await qc.cancelQueries({ queryKey: ["projects"] });

      // Optimistically update item sortOrder in the budget cache so the
      // UI reorders instantly while the PATCH is in flight.
      if (data.items && previousItems) {
        const sortOrderMap = new Map(data.items.map((it) => [it.id, it.sortOrder]));
        qc.setQueryData<BudgetItem[]>(["budget", projectId], (old) => {
          if (!old) return old;
          const updated = old.map((it) =>
            sortOrderMap.has(it.id)
              ? { ...it, sortOrder: sortOrderMap.get(it.id)! }
              : it,
          );
          // Re-sort by sortOrder (matching the API's `orderBy:
          // [sortOrder asc, createdAt asc]`) so the optimistic cache is
          // visually in the new order before the refetch lands.
          return [...updated].sort((a, b) => {
            const sa = a.sortOrder ?? 0;
            const sb = b.sortOrder ?? 0;
            if (sa !== sb) return sa - sb;
            const ta = new Date(a.createdAt).getTime();
            const tb = new Date(b.createdAt).getTime();
            return ta - tb;
          });
        });
      }

      // Optimistically update the project's `categoryOrder` JSON field so
      // categories reorder instantly in the budget table.
      if (data.categoryOrder && previousProjects) {
        const newCategoryOrder = JSON.stringify(data.categoryOrder);
        qc.setQueryData<Project[]>(["projects"], (old) =>
          old?.map((p) =>
            p.id === projectId ? { ...p, categoryOrder: newCategoryOrder } : p,
          ),
        );
      }

      return { previousItems, previousProjects };
    },
    onError: (_err, _vars, context) => {
      // Rollback to the snapshots on failure so the UI doesn't show a
      // reordered state that the server rejected.
      if (context?.previousItems) {
        qc.setQueryData(["budget", projectId], context.previousItems);
      }
      if (context?.previousProjects) {
        qc.setQueryData(["projects"], context.previousProjects);
      }
    },
    onSettled: () => {
      bustServerCache(projectId, ["dashboards", "budgets"]).then(() => {
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["projects"] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
    mutationFn: async (data: {
      items?: { id: string; sortOrder: number }[];
      categoryOrder?: string[];
    }) => {
      const res = await fetch(`/api/projects/${projectId}/reorder`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to reorder");
      }
      return res.json();
    },
  });
}

// ===== Export / Import =====
export function useExportState() {
  return useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/export");
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to export");
      }
      const blob = await res.blob();
      // Try to get filename from Content-Disposition
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/);
      const filename =
        match?.[1] ?? `stavba-export-${new Date().toISOString().substring(0, 10)}.json`;
      // Trigger download
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return { filename };
    },
  });
}

export function useImportState() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (file: File) => {
      const text = await file.text();
      const json = JSON.parse(text);
      const res = await fetch("/api/import", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(json),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to import");
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries();
    },
  });
}

// ===== CSV Export (per-project) =====
export function useExportCsv(projectId: string) {
  return useMutation({
    mutationFn: async (type: "budget" | "payments" | "time" | "contacts") => {
      const res = await fetch(`/api/projects/${projectId}/export-csv?type=${type}`);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to export CSV");
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="?([^"]+)"?/);
      const filename = match?.[1]
        ? decodeURIComponent(match[1])
        : `${projectId}-${type}.csv`;
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      return { filename };
    },
  });
}

// ===== Payments =====
export function usePayments(projectId: string | null) {
  return useQuery<Payment[]>({
    queryKey: ["payments", projectId],
    staleTime: 15 * 1000, // 15s — user adds payments often
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/payments`);
      if (!res.ok) throw new Error("Failed to load payments");
      return res.json();
    },
    enabled: !!projectId,
  });
}

export function useCreatePayment(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<Payment> & { amount: number; budgetItemId: string }) => {
      const res = await fetch(`/api/projects/${projectId}/payments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create payment");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "payments"]).then(() => {
        qc.invalidateQueries({ queryKey: ["payments", projectId] });
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

export function useUpdatePayment(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: async ({ id, data }) => {
      // Cancel outgoing refetches so they don't overwrite our optimistic update
      await qc.cancelQueries({ queryKey: ["payments", projectId] });
      // Snapshot previous value for rollback
      const previousPayments = qc.getQueryData<Payment[]>(["payments", projectId]);
      // Optimistically update the matching payment in the cache
      qc.setQueryData<Payment[]>(["payments", projectId], (old) =>
        old?.map((p) => (p.id === id ? { ...p, ...data } : p))
      );
      return { previousPayments };
    },
    onError: (_err, _vars, context) => {
      // Rollback to the snapshot on failure
      if (context?.previousPayments) {
        qc.setQueryData(["payments", projectId], context.previousPayments);
      }
    },
    onSettled: () => {
      bustServerCache(projectId, ["dashboards", "payments"]).then(() => {
        qc.invalidateQueries({ queryKey: ["payments", projectId] });
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
    mutationFn: async ({ id, data }: { id: string; data: Partial<Payment> }) => {
      const res = await fetch(`/api/payments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update payment");
      }
      return res.json();
    },
  });
}

export function useDeletePayment(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/payments/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete payment");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "payments"]).then(() => {
        qc.invalidateQueries({ queryKey: ["payments", projectId] });
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

// ===== Time Entries =====
export function useTimeEntries(projectId: string | null) {
  return useQuery<TimeEntry[]>({
    queryKey: ["time", projectId],
    staleTime: 15 * 1000, // 15s — user adds time entries often
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/time`);
      if (!res.ok) throw new Error("Failed to load time entries");
      return res.json();
    },
    enabled: !!projectId,
  });
}

export function useCreateTimeEntry(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<TimeEntry> & { hours: number; budgetItemId: string }) => {
      const res = await fetch(`/api/projects/${projectId}/time`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create time entry");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "time-entries"]).then(() => {
        qc.invalidateQueries({ queryKey: ["time", projectId] });
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

export function useUpdateTimeEntry(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: async ({ id, data }) => {
      // Cancel outgoing refetches so they don't overwrite our optimistic update
      await qc.cancelQueries({ queryKey: ["time", projectId] });
      // Snapshot previous value for rollback
      const previousEntries = qc.getQueryData<TimeEntry[]>(["time", projectId]);
      // Optimistically update the matching entry in the cache
      qc.setQueryData<TimeEntry[]>(["time", projectId], (old) =>
        old?.map((e) => (e.id === id ? { ...e, ...data } : e))
      );
      return { previousEntries };
    },
    onError: (_err, _vars, context) => {
      // Rollback to the snapshot on failure
      if (context?.previousEntries) {
        qc.setQueryData(["time", projectId], context.previousEntries);
      }
    },
    onSettled: () => {
      bustServerCache(projectId, ["dashboards", "time-entries"]).then(() => {
        qc.invalidateQueries({ queryKey: ["time", projectId] });
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
    mutationFn: async ({ id, data }: { id: string; data: Partial<TimeEntry> & { hours?: number } }) => {
      const res = await fetch(`/api/time-entries/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update time entry");
      }
      return res.json();
    },
  });
}

export function useDeleteTimeEntry(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/time-entries/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete time entry");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "time-entries"]).then(() => {
        qc.invalidateQueries({ queryKey: ["time", projectId] });
        qc.invalidateQueries({ queryKey: ["budget", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

// ===== Contacts =====
export function useContacts(projectId: string | null) {
  return useQuery<Contact[]>({
    queryKey: ["contacts", projectId],
    staleTime: 30 * 1000, // 30s — contacts change less often
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/contacts`);
      if (!res.ok) throw new Error("Failed to load contacts");
      return res.json();
    },
    enabled: !!projectId,
  });
}

export function useCreateContact(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: Partial<Contact>) => {
      const res = await fetch(`/api/projects/${projectId}/contacts`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create contact");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "contacts", "contact-stats"]).then(() => {
        qc.invalidateQueries({ queryKey: ["contacts", projectId] });
        qc.invalidateQueries({ queryKey: ["contactStats", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

export function useUpdateContact(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, data }: { id: string; data: Partial<Contact> }) => {
      const res = await fetch(`/api/contacts/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update contact");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "contacts", "contact-stats"]).then(() => {
        qc.invalidateQueries({ queryKey: ["contacts", projectId] });
        qc.invalidateQueries({ queryKey: ["contactStats", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

export function useDeleteContact(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/contacts/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete contact");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "contacts", "contact-stats"]).then(() => {
        qc.invalidateQueries({ queryKey: ["contacts", projectId] });
        qc.invalidateQueries({ queryKey: ["contactStats", projectId] });
        qc.invalidateQueries({ queryKey: ["dashboard", projectId] });
      });
    },
  });
}

// ===== Contact Persons (1:N) =====
// Persons are sub-entities of a contact — when a person is created/updated/
// deleted, we invalidate the parent contacts list so the UI re-fetches
// the nested persons array.
export function useCreateContactPerson(projectId: string, contactId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { firstName: string; lastName: string; phone?: string; email?: string; role?: string }) => {
      const res = await fetch(`/api/contacts/${contactId}/persons`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create person");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "contacts"]).then(() => {
        qc.invalidateQueries({ queryKey: ["contacts", projectId] });
      });
    },
  });
}

export function useDeleteContactPerson(projectId: string, contactId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (personId: string) => {
      const res = await fetch(`/api/contacts/${contactId}/persons/${personId}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete person");
      }
      return res.json();
    },
    onSuccess: () => {
      bustServerCache(projectId, ["dashboards", "contacts"]).then(() => {
        qc.invalidateQueries({ queryKey: ["contacts", projectId] });
      });
    },
  });
}

// ===== Dashboard =====
export function useDashboard(projectId: string | null) {
  return useQuery<Dashboard>({
    queryKey: ["dashboard", projectId],
    staleTime: 60 * 1000, // 60s — heavy aggregation, cached server-side
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/dashboard`);
      if (!res.ok) throw new Error("Failed to load dashboard");
      return res.json();
    },
    enabled: !!projectId,
  });
}

// ===== Contact Stats =====
export type ContactStat = {
  contactId: string;
  name: string;
  type: string;
  rating: number | null;
  totalPaid: number;
  totalHours: number;
  paymentCount: number;
  timeEntryCount: number;
  lastActivity: string | null;
};

export type WorkerStat = {
  name: string;
  hours: number;
  entries: number;
  type: string;
};

export function useContactStats(projectId: string | null) {
  return useQuery<{ contactStats: ContactStat[]; workerStats: WorkerStat[] }>({
    queryKey: ["contactStats", projectId],
    staleTime: 60 * 1000, // 60s — aggregated stats
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/contact-stats`);
      if (!res.ok) throw new Error("Failed to load contact stats");
      return res.json();
    },
    enabled: !!projectId,
  });
}

// ===== Contact Timeseries (graf Čas × Finance v detailu kontaktu) =====
// Minimální projekce dat (bucketing dělá klient přes
// src/lib/contact-timeseries.ts, aby přepínání granularity
// den/měsíc/rok bylo okamžité bez refetche).
export type ContactTimeseriesData = {
  entries: { date: string; dateTo: string | null; hours: number }[];
  payments: { date: string; amountConverted: number }[];
};

export function useContactTimeseries(projectId: string | null, contactId: string | null) {
  return useQuery<ContactTimeseriesData>({
    queryKey: ["contactTimeseries", projectId, contactId],
    staleTime: 30 * 1000, // 30s — shodné s TTL server cache
    queryFn: async () => {
      const res = await fetch(
        `/api/projects/${projectId}/contacts/${contactId}/timeseries`,
      );
      if (!res.ok) throw new Error("Failed to load contact timeseries");
      return res.json();
    },
    enabled: !!projectId && !!contactId,
  });
}

// ===== Spending Trend =====
export type SpendingMonth = {
  key: string;
  label: string;
  spend: number;
  hours: number;
};

export function useSpendingTrend(projectId: string | null) {
  return useQuery<{
    months: SpendingMonth[];
    totals: { totalSpend: number; totalHours: number; paymentCount: number; timeEntryCount: number };
  }>({
    queryKey: ["spendingTrend", projectId],
    staleTime: 5 * 60 * 1000, // 5min — historical data, rarely changes
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/spending-trend`);
      if (!res.ok) throw new Error("Failed to load spending trend");
      return res.json();
    },
    enabled: !!projectId,
  });
}

// ===== Audit Log =====
export type AuditLog = {
  id: string;
  projectId: string;
  entityType: string;
  entityId: string;
  action: string;
  field: string | null;
  oldValue: string | null;
  newValue: string | null;
  createdAt: string;
};

export type AuditLogResponse = {
  entries: AuditLog[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
  users: { id: string; name: string | null; email: string }[];
};

export function useAuditLog(projectId: string | null) {
  return useQuery<AuditLogResponse>({
    queryKey: ["auditLog", projectId],
    staleTime: 30 * 1000, // 30s — audit log updates on mutations
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/audit?pageSize=100`);
      if (!res.ok) throw new Error("Failed to load audit log");
      return res.json();
    },
    enabled: !!projectId,
  });
}

// ===== Comments =====
export type Comment = {
  id: string;
  budgetItemId: string;
  author: string;
  text: string;
  createdAt: string;
};

export function useComments(budgetItemId: string | null) {
  return useQuery<Comment[]>({
    queryKey: ["comments", budgetItemId],
    // Comments are conversation-like and users expect to always see the
    // latest ones when they open a dialog. Immediately stale + force a
    // refetch on every mount.
    staleTime: 0,
    queryFn: async () => {
      const res = await fetch(`/api/budget-items/${budgetItemId}/comments`);
      if (!res.ok) throw new Error("Failed to load comments");
      return res.json();
    },
    enabled: !!budgetItemId,
    refetchOnMount: "always",
  });
}

export function useCreateComment(budgetItemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { author: string; text: string }) => {
      const res = await fetch(`/api/budget-items/${budgetItemId}/comments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create comment");
      }
      return res.json();
    },
    onSuccess: () => {
      // Remove any cached data first, then invalidate so the query
      // refetches from the server even if staleTime was non-zero.
      qc.removeQueries({ queryKey: ["comments", budgetItemId] });
      qc.invalidateQueries({ queryKey: ["comments", budgetItemId] });
    },
  });
}

export function useDeleteComment(budgetItemId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/comments/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete comment");
      }
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["comments", budgetItemId] });
    },
  });
}

// ===== Notes (per-project plain-text notes with author + timestamp) =====
export type Note = {
  id: string;
  projectId: string;
  author: string;
  text: string;
  createdAt: string;
};

export function useNotes(projectId: string | null) {
  return useQuery<Note[]>({
    queryKey: ["notes", projectId],
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/notes`);
      if (!res.ok) throw new Error("Failed to load notes");
      return res.json();
    },
    enabled: !!projectId,
    // Always show the latest notes when the tab is opened.
    staleTime: 0,
    refetchOnMount: "always",
  });
}

export function useCreateNote(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { author: string; text: string }) => {
      const res = await fetch(`/api/projects/${projectId}/notes`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create note");
      }
      return res.json();
    },
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ["notes", projectId] });
      const previousNotes = qc.getQueryData<Note[]>(["notes", projectId]);
      // Optimistically prepend the new note so it appears at the top of
      // the list immediately. We use a temp id and the current time so
      // the UI has something to render while the POST is in flight.
      const optimistic: Note = {
        id: `temp-${Date.now()}`,
        projectId,
        author: (data.author || "Anonym").trim().slice(0, 100) || "Anonym",
        text: data.text.trim(),
        createdAt: new Date().toISOString(),
      };
      qc.setQueryData<Note[]>(["notes", projectId], (old) => [
        optimistic,
        ...(old ?? []),
      ]);
      return { previousNotes, optimisticId: optimistic.id };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousNotes) {
        qc.setQueryData(["notes", projectId], context.previousNotes);
      }
    },
    onSuccess: (created, _vars, context) => {
      // Replace the temp optimistic note with the real one returned by the API.
      if (context?.optimisticId) {
        qc.setQueryData<Note[]>(["notes", projectId], (old) =>
          old?.map((n) => (n.id === context.optimisticId ? created : n)),
        );
      }
    },
    onSettled: () => {
      bustServerCache(projectId, ["dashboards", "notes"]).then(() => {
        qc.invalidateQueries({ queryKey: ["notes", projectId] });
      });
    },
  });
}

// Update an existing note. Accepts partial { text?, author? } — at least
// one of the two must be provided. Uses optimistic update so the UI feels
// instant when the user saves an edit.
export function useUpdateNote(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: async (data: { id: string; text?: string; author?: string }) => {
      const res = await fetch(`/api/notes/${data.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...(data.text !== undefined ? { text: data.text } : {}),
          ...(data.author !== undefined ? { author: data.author } : {}),
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update note");
      }
      return res.json();
    },
    onMutate: async (data) => {
      await qc.cancelQueries({ queryKey: ["notes", projectId] });
      const previousNotes = qc.getQueryData<Note[]>(["notes", projectId]);
      qc.setQueryData<Note[]>(["notes", projectId], (old) =>
        old?.map((n) =>
          n.id === data.id
            ? {
                ...n,
                ...(data.text !== undefined ? { text: data.text.trim() } : {}),
                ...(data.author !== undefined
                  ? { author: (data.author.trim() || "Anonym").slice(0, 100) }
                  : {}),
              }
            : n,
        ),
      );
      return { previousNotes };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousNotes) {
        qc.setQueryData(["notes", projectId], context.previousNotes);
      }
    },
    onSettled: () => {
      bustServerCache(projectId, ["dashboards", "notes"]).then(() => {
        qc.invalidateQueries({ queryKey: ["notes", projectId] });
      });
    },
  });
}

export function useDeleteNote(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onMutate: async (id: string) => {
      await qc.cancelQueries({ queryKey: ["notes", projectId] });
      const previousNotes = qc.getQueryData<Note[]>(["notes", projectId]);
      qc.setQueryData<Note[]>(["notes", projectId], (old) =>
        old?.filter((n) => n.id !== id),
      );
      return { previousNotes };
    },
    onError: (_err, _vars, context) => {
      if (context?.previousNotes) {
        qc.setQueryData(["notes", projectId], context.previousNotes);
      }
    },
    onSettled: () => {
      bustServerCache(projectId, ["dashboards", "notes"]).then(() => {
        qc.invalidateQueries({ queryKey: ["notes", projectId] });
      });
    },
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/notes/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete note");
      }
      return res.json();
    },
  });
}

// ===== Project Attachments =====

export type AttachmentVersion = {
  id: string;
  version: number;
  url: string;
  createdBy: string | null;
  createdAt: string;
};

export type ProjectAttachment = {
  id: string;
  projectId: string;
  category: string;
  type: string;
  label: string;
  url: string;
  version: number;
  createdBy: string | null;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
  versions: AttachmentVersion[];
};

export function useProjectAttachments(projectId: string | null) {
  return useQuery<ProjectAttachment[]>({
    queryKey: ["attachments", projectId],
    staleTime: 30 * 1000,
    queryFn: async () => {
      const res = await fetch(`/api/projects/${projectId}/attachments`);
      if (!res.ok) throw new Error("Failed to load attachments");
      return res.json();
    },
    enabled: !!projectId,
  });
}

export function useCreateAttachment(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onSettled: () => qc.invalidateQueries({ queryKey: ["attachments", projectId] }),
    mutationFn: async (data: { category: string; type?: string; label: string; url: string }) => {
      const res = await fetch(`/api/projects/${projectId}/attachments`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to create attachment");
      }
      return res.json();
    },
  });
}

export function useUpdateAttachment(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onSettled: () => qc.invalidateQueries({ queryKey: ["attachments", projectId] }),
    mutationFn: async ({ id, data }: { id: string; data: Partial<{ label: string; category: string; type: string; url: string; sortOrder: number }> }) => {
      const res = await fetch(`/api/attachments/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to update attachment");
      }
      return res.json();
    },
  });
}

export function useDeleteAttachment(projectId: string) {
  const qc = useQueryClient();
  return useMutation({
    onSettled: () => qc.invalidateQueries({ queryKey: ["attachments", projectId] }),
    mutationFn: async (id: string) => {
      const res = await fetch(`/api/attachments/${id}`, { method: "DELETE" });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        throw new Error(err.error || "Failed to delete attachment");
      }
      return res.json();
    },
  });
}
