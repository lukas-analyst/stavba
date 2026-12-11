"use client";

import { useState, useMemo, useEffect } from "react";
import { useTranslations, useLocale } from "next-intl";
import {
  useProjectAttachments,
  useDeleteAttachment,
  type ProjectAttachment,
} from "@/lib/api";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import {
  Plus,
  Search,
  Pencil,
  Trash2,
  ExternalLink,
  MoreHorizontal,
  Copy,
  Paperclip,
  Compass,
  FileText,
  MapPin,
  UtensilsCrossed,
  Bath,
  Zap,
  Pipette,
  Droplets,
  Network,
  Thermometer,
  Building2,
  FileCheck,
  Gauge,
  Flame,
  ShieldCheck,
  Camera,
  FileSignature,
  Receipt,
  Layers,
  SquareStack,
  BrickWall,
  Shield,
  CornerDownRight,
  Sun,
  Home,
  Wind,
  CircleDot,
  RectangleHorizontal,
  DoorOpen,
  ArrowUp,
  ArrowDown,
  ArrowUpDown,
  Loader2,
} from "lucide-react";
import { formatDate, toBcp47 } from "@/lib/format";
import type { Locale } from "@/i18n/config";
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import { EmptyStateBox } from "@/components/empty-state-box";
import { TabSkeleton } from "@/components/ui/tab-skeleton";
import { QueryError } from "@/components/ui/query-error";
import { SearchableSelect } from "@/components/ui/searchable-select";
import { useDebouncedValue } from "@/hooks/use-debounced-value";
import { useAppStore } from "@/lib/store";
import { AttachmentDialog } from "@/components/tabs/management/attachment-dialog";
import {
  ATTACHMENT_CATEGORIES,
  ATTACHMENT_TYPES,
  ATTACHMENT_TYPE_COLORS,
  type AttachmentCategory,
  type AttachmentType,
} from "@/components/tabs/management/types";

// =====================================================================
// DocumentsTab — project attachments (documents / links) in a sortable,
// searchable, filterable table with full CRUD.
// ---------------------------------------------------------------------
// - Table columns: Icon | Name (link) | Category | URL | Updated | Actions
// - Sort by clicking column headers (name, category, updated) — toggle asc/desc
// - Debounced text search across name, category label, raw category, URL
// - Category filter via SearchableSelect (all ATTACHMENT_CATEGORIES + "All")
// - Add / Edit / Duplicate via existing AttachmentDialog
// - Delete with confirmation (AlertDialog)
// - Read-only mode when `isGuest` is true (hide add/edit/duplicate/delete)
// - Loading → TabSkeleton, Error → QueryError, Empty → EmptyStateBox
// - Mobile responsive: table has min-w-[800px] + horizontal scroll wrapper
// =====================================================================

// Category → icon mapping (mirrors the one in attachment-list.tsx).
// Not exported from attachment-list.tsx so we keep a local copy here.
const CATEGORY_ICONS: Record<string, typeof Paperclip> = {
  study: Compass,
  documentation: FileText,
  map: MapPin,
  kitchen_layout: UtensilsCrossed,
  bathroom_layout: Bath,
  electrical_layout: Zap,
  plumbing_waste: Pipette,
  plumbing_water: Droplets,
  data_layout: Network,
  heating_layout: Thermometer,
  structural_report: Building2,
  survey: MapPin,
  permit: FileCheck,
  energy_audit: Gauge,
  fire_safety: Flame,
  warranty: ShieldCheck,
  photos: Camera,
  contracts: FileSignature,
  invoices: Receipt,
  floor_composition: Layers,
  ceiling_composition: SquareStack,
  wall_composition: BrickWall,
  insulation: Shield,
  corners: CornerDownRight,
  terrace: Sun,
  roof: Home,
  chimney: Wind,
  roof_penetrations: CircleDot,
  windows: RectangleHorizontal,
  doors: DoorOpen,
  other: Paperclip,
};

// O(1) lookup for "is this a known built-in category?". Used by the
// category label helper to decide between the translated label (built-in)
// and the raw string (user-created / custom category).
const KNOWN_CATEGORY_SET: Set<string> = new Set(ATTACHMENT_CATEGORIES);

type SortKey = "name" | "category" | "type" | "updated";
type SortDir = "asc" | "desc";

// Dialog "intent" — drives what AttachmentDialog renders:
//   - null              → closed
//   - "new"             → add mode (attachment={null})
//   - ProjectAttachment → edit mode (real id) OR duplicate mode (id="")
type DialogIntent = ProjectAttachment | "new" | null;

export function DocumentsTab({ projectId }: { projectId: string }) {
  const t = useTranslations("tabs.documents");
  const tc = useTranslations("common");
  const tCategories = useTranslations("common.attachments.categories");
  const tTypes = useTranslations("common.attachments.types");
  const locale = useLocale() as Locale;
  const bcp47 = toBcp47(locale);

  const {
    data: attachments,
    isLoading,
    isError,
    refetch,
  } = useProjectAttachments(projectId);
  const deleteAttachment = useDeleteAttachment(projectId);

  // Guest mode — when true, the tab is read-only (no Add/Edit/Duplicate/Delete).
  const isGuest = useAppStore((s) => s.isGuest);

  // Toolbar state
  const [search, setSearch] = useState("");
  const debouncedSearch = useDebouncedValue(search, 250);
  // Two independent filters that work together (AND logic):
  //   - typeFilter     : one of ATTACHMENT_TYPES + "all"
  //   - categoryFilter : one of ATTACHMENT_CATEGORIES + "all"
  // Both default to "all" so the table shows everything on first render.
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [sortKey, setSortKey] = useState<SortKey>("updated");
  const [sortDir, setSortDir] = useState<SortDir>("desc");

  // Dialog state — `dialogIntent` controls visibility + content,
  // `dialogKey` forces a remount of AttachmentDialog on every open so
  // its internal useState initializers pick up the latest attachment
  // (otherwise React reuses the instance and the form shows stale data
  // when re-opened with a different attachment).
  const [dialogIntent, setDialogIntent] = useState<DialogIntent>(null);
  const [dialogKey, setDialogKey] = useState(0);
  const openDialog = (intent: DialogIntent) => {
    setDialogIntent(intent);
    setDialogKey((k) => k + 1);
  };

  // Delete confirmation state — holds the attachment pending deletion
  // while the user confirms. null = dialog closed.
  const [deleteTarget, setDeleteTarget] = useState<ProjectAttachment | null>(null);

  // Category label helper:
  // - Known built-in categories (in ATTACHMENT_CATEGORIES) → translated label
  // - Custom / user-created / unknown categories → raw string
  const categoryLabel = (category: string): string => {
    if (KNOWN_CATEGORY_SET.has(category)) {
      return tCategories(category as AttachmentCategory);
    }
    return category;
  };

  // Type label helper — translates the type id via the shared
  // `common.attachments.types.*` namespace. Falls back to the raw id
  // for any unknown value (defensive: a stale attachment from the DB
  // could have a type that was removed in a future migration).
  const typeLabel = (typeId: string): string => {
    if ((ATTACHMENT_TYPES as readonly string[]).includes(typeId)) {
      return tTypes(typeId as AttachmentType);
    }
    return typeId || "other";
  };

  // Filter + sort pipeline
  const filtered = useMemo(() => {
    const arr = (attachments ?? []).filter((att) => {
      // AND logic: both filters must match (or be "all")
      if (typeFilter !== "all" && att.type !== typeFilter) return false;
      if (categoryFilter !== "all" && att.category !== categoryFilter) return false;
      if (debouncedSearch.trim()) {
        const q = debouncedSearch.toLowerCase();
        const catLabel = categoryLabel(att.category).toLowerCase();
        const tLabel = typeLabel(att.type).toLowerCase();
        const text =
          `${att.label} ${att.category} ${catLabel} ${att.type} ${tLabel} ${att.url}`.toLowerCase();
        if (!text.includes(q)) return false;
      }
      return true;
    });

    arr.sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "name":
          cmp = a.label.localeCompare(b.label, bcp47);
          break;
        case "category":
          cmp = categoryLabel(a.category).localeCompare(
            categoryLabel(b.category),
            bcp47,
          );
          break;
        case "type":
          cmp = typeLabel(a.type).localeCompare(typeLabel(b.type), bcp47);
          break;
        case "updated":
        default:
          cmp =
            new Date(a.updatedAt).getTime() - new Date(b.updatedAt).getTime();
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });

    return arr;
  }, [attachments, debouncedSearch, typeFilter, categoryFilter, sortKey, sortDir, bcp47]);

  // Toggle sort: clicking a header either flips the direction of the
  // current sort key, or sets a new sort key with a sensible default
  // direction (asc for name/category — A→Z; desc for updated — newest first).
  const handleSort = (key: SortKey) => {
    if (key === sortKey) {
      setSortDir((d) => (d === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "updated" ? "desc" : "asc");
    }
  };

  const handleAdd = () => openDialog("new");

  // Listen for FAB "add document" trigger (mobile contextual FAB).
  // No-op in guest mode — the add dialog should never open.
  useEffect(() => {
    const handler = (e: Event) => {
      if (isGuest) return;
      const action = (e as CustomEvent<string>).detail;
      if (action === "add-document") {
        openDialog("new");
      }
    };
    window.addEventListener("stavba:fab-add", handler);
    return () => window.removeEventListener("stavba:fab-add", handler);
  }, [isGuest]);

  const handleEdit = (att: ProjectAttachment) => openDialog(att);
  const handleDuplicate = (att: ProjectAttachment) =>
    openDialog({
      ...att,
      id: "",
      label: `${att.label} ${t("duplicateSuffix")}`,
    });

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    const att = deleteTarget;
    try {
      await deleteAttachment.mutateAsync(att.id);
      toast.success(t("toasts.deleteSuccess"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toasts.deleteError"));
    } finally {
      setDeleteTarget(null);
    }
  };

  if (isError) return <QueryError onRetry={() => refetch()} />;

  // SearchableSelect options for the type filter:
  // "All" first, then every ATTACHMENT_TYPES (translated).
  const typeOptions = [
    { value: "all", label: t("filterAll") },
    ...ATTACHMENT_TYPES.map((typeId) => ({
      value: typeId,
      label: tTypes(typeId),
    })),
  ];

  // SearchableSelect options for the category filter:
  // "All" first, then every known built-in category (translated).
  const categoryOptions = [
    { value: "all", label: t("filterAll") },
    ...ATTACHMENT_CATEGORIES.map((cat) => ({
      value: cat,
      label: tCategories(cat),
    })),
  ];

  // Sortable column header — clicking toggles direction; an arrow icon
  // shows the active direction (or a faint up/down icon when inactive).
  const SortHeader = ({
    k,
    label,
    className,
  }: {
    k: SortKey;
    label: string;
    className?: string;
  }) => {
    const active = sortKey === k;
    return (
      <TableHead
        className={cn("type-label-sm uppercase", className)}
        aria-sort={
          active
            ? sortDir === "asc"
              ? "ascending"
              : "descending"
            : "none"
        }
      >
        <button
          type="button"
          onClick={() => handleSort(k)}
          className={cn(
            "inline-flex items-center gap-1 rounded-md px-0.5 transition-colors hover:text-foreground",
            active ? "text-foreground" : "text-on-surface-variant",
          )}
        >
          {label}
          {active ? (
            sortDir === "asc" ? (
              <ArrowUp className="h-3 w-3" />
            ) : (
              <ArrowDown className="h-3 w-3" />
            )
          ) : (
            <ArrowUpDown className="h-3 w-3 opacity-40" />
          )}
        </button>
      </TableHead>
    );
  };

  return (
    <div id="documents-root" className="space-y-4">
      {/* Toolbar: search input (left) + type filter + category filter + Add button (right) */}
      <div
        id="documents-toolbar"
        className="flex flex-wrap items-center gap-2"
      >
        <div className="relative w-full sm:w-64">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={t("search")}
            aria-label={t("search")}
            className="h-9 rounded-full pl-8"
          />
        </div>
        {/* Type filter — coexists with the category filter (AND logic). */}
        <div className="w-full sm:w-44">
          <SearchableSelect
            options={typeOptions}
            value={typeFilter}
            onChange={setTypeFilter}
            placeholder={t("filterAll")}
            searchPlaceholder={t("filterType")}
            id="documents-type-filter"
          />
        </div>
        <div className="w-full sm:w-56">
          <SearchableSelect
            options={categoryOptions}
            value={categoryFilter}
            onChange={setCategoryFilter}
            placeholder={t("filterAll")}
            searchPlaceholder={t("filterCategory")}
            id="documents-category-filter"
          />
        </div>
        {/* Desktop "Add document" button — hidden on mobile (mobile uses the
            FAB) and in guest mode (guests can't add). Pushed to the right
            edge with ml-auto so it sits at the end of the toolbar row. */}
        {!isGuest && (
          <Button
            onClick={handleAdd}
            className="ml-auto gap-1.5 rounded-full"
            size="sm"
          >
            <Plus className="h-4 w-4" />
            {t("button.add")}
          </Button>
        )}
      </div>

      {isLoading ? (
        <TabSkeleton />
      ) : !attachments || attachments.length === 0 ? (
        <EmptyStateBox
          icon={Paperclip}
          title={t("empty.title")}
          description={t("empty.description")}
          action={
            !isGuest && (
              <Button size="sm" onClick={handleAdd}>
                <Plus className="mr-1 h-4 w-4" /> {t("button.add")}
              </Button>
            )
          }
        />
      ) : filtered.length === 0 ? (
        <EmptyStateBox
          icon={Search}
          title={t("empty.noMatch")}
          description={t("empty.noMatchDescription")}
        />
      ) : (
        <div className="overflow-x-auto scrollbar-thin rounded-lg border border-outline-variant bg-card">
          <Table className="min-w-[880px]">
            <TableHeader>
              <TableRow className="bg-surface-container-high">
                {/* Icon column — no label */}
                <TableHead className="w-12 type-label-sm uppercase text-on-surface-variant"></TableHead>
                <SortHeader k="name" label={t("column.name")} />
                <SortHeader k="category" label={t("column.category")} />
                <SortHeader k="type" label={t("column.type")} />
                <TableHead className="type-label-sm uppercase text-on-surface-variant">
                  {t("column.url")}
                </TableHead>
                <SortHeader k="updated" label={t("column.updated")} />
                {!isGuest && (
                  <TableHead className="type-label-sm uppercase text-right text-on-surface-variant">
                    {t("column.actions")}
                  </TableHead>
                )}
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((att) => {
                const Icon = CATEGORY_ICONS[att.category] ?? Paperclip;
                return (
                  <TableRow key={att.id} className="hover:bg-surface-container">
                    {/* Icon */}
                    <TableCell className="py-2.5">
                      <div className="flex h-8 w-8 items-center justify-center rounded-md bg-secondary-container text-secondary-container-foreground">
                        <Icon className="h-4 w-4" />
                      </div>
                    </TableCell>
                    {/* Name — clickable link (opens URL in new tab) */}
                    <TableCell className="py-2.5">
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 text-foreground transition-colors hover:text-primary"
                        title={att.url}
                      >
                        <span className="type-body max-w-[260px] truncate font-medium">
                          {att.label}
                        </span>
                        <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                      </a>
                    </TableCell>
                    {/* Category */}
                    <TableCell className="py-2.5 whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className="type-label-sm font-normal"
                      >
                        {categoryLabel(att.category)}
                      </Badge>
                    </TableCell>
                    {/* Type — colored badge using ATTACHMENT_TYPE_COLORS. Falls
                        back to the "other" color for any unknown type id
                        (defensive: a stale DB row could have a removed type). */}
                    <TableCell className="py-2.5 whitespace-nowrap">
                      <Badge
                        variant="outline"
                        className={cn(
                          "type-label-sm border-transparent font-medium",
                          ATTACHMENT_TYPE_COLORS[att.type] ??
                            ATTACHMENT_TYPE_COLORS.other,
                        )}
                      >
                        {typeLabel(att.type)}
                      </Badge>
                    </TableCell>
                    {/* URL */}
                    <TableCell className="py-2.5">
                      <a
                        href={att.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="type-label-sm block max-w-[240px] truncate text-muted-foreground transition-colors hover:text-primary"
                        title={att.url}
                      >
                        {att.url}
                      </a>
                    </TableCell>
                    {/* Updated */}
                    <TableCell className="type-label-sm py-2.5 whitespace-nowrap tabular-nums text-muted-foreground">
                      {formatDate(
                        att.updatedAt,
                        { day: "2-digit", month: "2-digit", year: "numeric" },
                        locale,
                      )}
                    </TableCell>
                    {/* Actions */}
                    {!isGuest && (
                      <TableCell className="py-2.5 text-right whitespace-nowrap">
                        <DropdownMenu>
                          <DropdownMenuTrigger asChild>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              aria-label={t("column.actions")}
                            >
                              <MoreHorizontal className="h-4 w-4" />
                            </Button>
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => handleEdit(att)}>
                              <Pencil className="mr-2 h-3.5 w-3.5" />{" "}
                              {tc("edit")}
                            </DropdownMenuItem>
                            <DropdownMenuItem
                              onClick={() => handleDuplicate(att)}
                            >
                              <Copy className="mr-2 h-3.5 w-3.5" />{" "}
                              {t("button.duplicate")}
                            </DropdownMenuItem>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              className="text-destructive focus:text-destructive"
                              onClick={() => setDeleteTarget(att)}
                            >
                              <Trash2 className="mr-2 h-3.5 w-3.5" />{" "}
                              {tc("delete")}
                            </DropdownMenuItem>
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </TableCell>
                    )}
                  </TableRow>
                );
              })}
            </TableBody>
          </Table>
        </div>
      )}

      {/* AttachmentDialog — add / edit / duplicate.
          `dialogKey` forces a fresh mount on every open so the dialog's
          internal useState picks up the latest pre-fill data. */}
      {dialogIntent !== null && (
        <AttachmentDialog
          key={dialogKey}
          projectId={projectId}
          attachment={dialogIntent === "new" ? null : dialogIntent}
          onClose={() => setDialogIntent(null)}
        />
      )}

      {/* Delete confirmation */}
      <AlertDialog
        open={deleteTarget !== null}
        onOpenChange={(o) => !o && setDeleteTarget(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t("confirmDelete.title")}</AlertDialogTitle>
            <AlertDialogDescription>
              {t("confirmDelete.body", { name: deleteTarget?.label ?? "" })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t("confirmDelete.cancel")}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleConfirmDelete}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
              disabled={deleteAttachment.isPending}
            >
              {deleteAttachment.isPending && (
                <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />
              )}
              {t("confirmDelete.confirm")}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
