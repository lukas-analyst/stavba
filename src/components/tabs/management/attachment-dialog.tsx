"use client";

import { useState, useMemo } from "react";
import { useTranslations } from "next-intl";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Loader2, History, RotateCcw, Paperclip, ExternalLink, Plus } from "lucide-react";
import {
  useCreateAttachment,
  useUpdateAttachment,
  useProjectAttachments,
  type ProjectAttachment,
} from "@/lib/api";
import { toast } from "sonner";
import { SearchableSelect } from "@/components/ui/searchable-select";
import {
  ATTACHMENT_CATEGORIES,
} from "./types";

// Known categories set — O(1) lookup for distinguishing built-in vs custom.
const KNOWN_CATEGORY_SET = new Set<string>(ATTACHMENT_CATEGORIES);

export function AttachmentDialog({
  projectId,
  attachment,
  onClose,
}: {
  projectId: string;
  attachment: ProjectAttachment | null;
  onClose: () => void;
}) {
  const t = useTranslations("common.attachments");
  const tc = useTranslations("common");
  // `isEdit` requires both a non-null attachment AND a non-empty id.
  // This lets callers pre-fill the form for a "duplicate" action by
  // passing `{ ...original, id: "" }` — the dialog renders the pre-filled
  // values but saves via the create (POST) path instead of PATCH.
  const isEdit = !!attachment && !!attachment.id;
  const createAttachment = useCreateAttachment(projectId);
  const updateAttachment = useUpdateAttachment(projectId);

  // Fetch existing attachments to extract custom categories used in this project.
  // Custom categories = categories not in ATTACHMENT_CATEGORIES (user-created).
  const { data: existingAttachments } = useProjectAttachments(projectId);

  const [category, setCategory] = useState<string>(
    attachment?.category ?? "other",
  );
  const [label, setLabel] = useState(attachment?.label ?? "");
  const [url, setUrl] = useState(attachment?.url ?? "");
  const [urlChanged, setUrlChanged] = useState(false);
  // Custom category input — shown when user picks "Create new category"
  const [customCategory, setCustomCategory] = useState("");
  const [isCustomMode, setIsCustomMode] = useState(
    !!attachment?.category && !KNOWN_CATEGORY_SET.has(attachment.category),
  );

  // Extract custom categories from existing attachments (distinct, not in known set).
  // These are shown in the SearchableSelect alongside built-in categories.
  const customCategories = useMemo(() => {
    if (!existingAttachments) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const att of existingAttachments) {
      if (att.category && !KNOWN_CATEGORY_SET.has(att.category) && !seen.has(att.category)) {
        seen.add(att.category);
        result.push(att.category);
      }
    }
    return result.sort((a, b) => a.localeCompare(b));
  }, [existingAttachments]);

  // Build the options for SearchableSelect:
  // 1. Built-in categories (translated)
  // 2. Custom categories from this project (raw text)
  // 3. "Create new category" option
  const categoryOptions = useMemo(() => {
    const builtIn = ATTACHMENT_CATEGORIES.map((cat) => ({
      value: cat,
      label: t(`categories.${cat}`),
    }));
    const custom = customCategories.map((cat) => ({
      value: cat,
      label: cat,
    }));
    return [...builtIn, ...custom];
  }, [t, customCategories]);

  // Get the display label for the currently selected category
  const currentCategoryLabel = useMemo(() => {
    if (isCustomMode) return customCategory || category;
    if (KNOWN_CATEGORY_SET.has(category)) return t(`categories.${category}`);
    return category; // custom category from existing attachments
  }, [isCustomMode, customCategory, category, t]);

  const handleSave = async () => {
    if (!label.trim() || !url.trim()) return;

    // Determine the final category value
    const finalCategory = isCustomMode
      ? (customCategory.trim() || category)
      : category;

    try {
      if (isEdit && attachment) {
        await updateAttachment.mutateAsync({
          id: attachment.id,
          data: {
            label: label.trim(),
            category: finalCategory,
            url: urlChanged ? url.trim() : undefined,
          },
        });
        toast.success(t("toasts.updateSuccess"));
      } else {
        await createAttachment.mutateAsync({
          category: finalCategory,
          label: label.trim(),
          url: url.trim(),
        });
        toast.success(t("toasts.createSuccess"));
      }
      onClose();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "";
      if (isEdit) {
        toast.error(msg || t("toasts.updateError"));
      } else {
        toast.error(msg || t("toasts.createError"));
      }
    }
  };

  const handleRestore = async (oldUrl: string) => {
    setUrl(oldUrl);
    setUrlChanged(true);
    toast.info(t("restore") + " — " + t("label.url") + " ✓");
  };

  const isPending = createAttachment.isPending || updateAttachment.isPending;

  return (
    <Dialog open={true} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 type-headline">
            <Paperclip className="h-4 w-4 text-primary" />
            {isEdit ? t("edit") : t("add")}
          </DialogTitle>
          <DialogDescription>
            {attachment?.label ?? t("title")}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          {/* Kategorie — SearchableSelect with built-in + custom + create new */}
          <div className="space-y-2">
            <Label htmlFor="att-category" className="type-label font-medium text-on-surface-variant">
              {t("label.category")}
            </Label>
            {isCustomMode ? (
              <div className="flex gap-2">
                <Input
                  id="att-category"
                  value={customCategory}
                  onChange={(e) => setCustomCategory(e.target.value)}
                  placeholder={t("placeholder.customCategory")}
                  className="h-9 rounded-md border-outline-variant bg-surface-container-low"
                  autoFocus
                />
                <Button
                  variant="outline"
                  size="sm"
                  className="h-9 shrink-0 rounded-md"
                  onClick={() => {
                    setIsCustomMode(false);
                    setCustomCategory("");
                    setCategory("other");
                  }}
                >
                  {tc("cancel")}
                </Button>
              </div>
            ) : (
              <div className="space-y-1.5">
                <SearchableSelect
                  options={categoryOptions}
                  value={category}
                  onChange={(v) => setCategory(v)}
                  placeholder={t("label.category")}
                  searchPlaceholder={t("search.category")}
                  emptyText={t("empty.category")}
                  className="h-9"
                />
                <button
                  type="button"
                  onClick={() => {
                    setIsCustomMode(true);
                    setCustomCategory("");
                  }}
                  className="inline-flex items-center gap-1 type-label text-primary hover:underline"
                >
                  <Plus className="h-3 w-3" />
                  {t("button.createCategory")}
                </button>
              </div>
            )}
          </div>

          {/* Název */}
          <div className="space-y-2">
            <Label htmlFor="att-label" className="type-label font-medium text-on-surface-variant">
              {t("label.name")}
            </Label>
            <Input
              id="att-label"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              placeholder={t("placeholder.name")}
              className="h-9 rounded-md border-outline-variant bg-surface-container-low"
            />
          </div>

          {/* URL */}
          <div className="space-y-2">
            <Label htmlFor="att-url" className="type-label font-medium text-on-surface-variant">
              {t("label.url")}
            </Label>
            <div className="relative">
              <Input
                id="att-url"
                type="url"
                value={url}
                onChange={(e) => {
                  setUrl(e.target.value);
                  setUrlChanged(true);
                }}
                placeholder={t("placeholder.url")}
                className="h-9 rounded-md border-outline-variant bg-surface-container-low pr-9"
              />
              <ExternalLink className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
            </div>
          </div>

          {/* Historie verzí — jen v edit módu */}
          {isEdit && attachment && attachment.versions.length > 1 && (
            <div className="space-y-2">
              <div className="flex items-center gap-1.5 type-label font-medium text-on-surface-variant">
                <History className="h-3 w-3" />
                {t("history")}
              </div>
              <div className="max-h-40 space-y-0.5 overflow-y-auto scrollbar-thin rounded-md border border-outline-variant bg-surface-container-lowest">
                {attachment.versions.map((v) => (
                  <div
                    key={v.id}
                    className="flex items-center gap-2 px-3 py-2 type-label-sm"
                  >
                    <span className="shrink-0 tabular-nums font-semibold text-on-surface-variant">
                      v{v.version}
                    </span>
                    <span className="min-w-0 flex-1 truncate text-muted-foreground">
                      {v.url}
                    </span>
                    {v.version === attachment.version ? (
                      <span className="shrink-0 rounded bg-success-soft px-1.5 py-0.5 type-label-sm font-medium text-success-strong">
                        {t("current")}
                      </span>
                    ) : (
                      <Button
                        variant="ghost"
                        size="sm"
                        className="h-6 shrink-0 px-2"
                        onClick={() => handleRestore(v.url)}
                      >
                        <RotateCcw className="mr-1 h-3 w-3" />
                        {t("restore")}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>{tc("cancel")}</Button>
          <Button
            onClick={handleSave}
            disabled={isPending || !label.trim() || !url.trim() || (isCustomMode && !customCategory.trim())}
          >
            {isPending && <Loader2 className="mr-2 h-3.5 w-3.5 animate-spin" />}
            {tc("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
