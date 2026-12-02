"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Pencil, Trash2, Loader2, Paperclip, Compass, FileText, MapPin, UtensilsCrossed, Bath, Zap, Pipette, Droplets, Network, Thermometer } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  useProjectAttachments,
  useDeleteAttachment,
  type ProjectAttachment,
} from "@/lib/api";
import { toast } from "sonner";
import { AttachmentDialog } from "./attachment-dialog";
import type { AttachmentCategory } from "./types";

// Category → icon mapping for inline display in list rows.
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
  other: Paperclip,
};

export function AttachmentList({
  projectId,
  canEdit,
}: {
  projectId: string;
  canEdit: boolean;
}) {
  const t = useTranslations("common.attachments");
  const tCategories = useTranslations("common.attachments.categories");
  const { data: attachments, isLoading } = useProjectAttachments(projectId);
  const deleteAttachment = useDeleteAttachment(projectId);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingAttachment, setEditingAttachment] = useState<ProjectAttachment | null>(null);

  const handleAdd = () => {
    setEditingAttachment(null);
    setDialogOpen(true);
  };

  const handleEdit = (att: ProjectAttachment) => {
    setEditingAttachment(att);
    setDialogOpen(true);
  };

  const handleDelete = async (att: ProjectAttachment) => {
    if (!confirm(t("deleteConfirm"))) return;
    try {
      await deleteAttachment.mutateAsync(att.id);
      toast.success(t("toasts.deleteSuccess"));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : t("toasts.deleteError"));
    }
  };

  return (
    <Card className="bg-surface-container-low shadow-sm">
      <CardHeader className="pb-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex-1">
            <CardTitle className="flex items-center gap-2 type-title-lg">
              <Paperclip className="h-4 w-4 text-primary" />
              {t("title")}
            </CardTitle>
            <CardDescription className="mt-1 type-body text-on-surface-variant">
              {attachments && attachments.length > 0
                ? `${attachments.length} ${attachments.length === 1 ? t("version") : t("title").toLowerCase()}`
                : t("noAttachments")}
            </CardDescription>
          </div>
          {canEdit && (
            <Button
              variant="outline"
              size="sm"
              className="shrink-0 rounded-full gap-1.5"
              onClick={handleAdd}
            >
              <Plus className="h-4 w-4" /> {t("add")}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent className="space-y-3">
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : !attachments || attachments.length === 0 ? (
          <p className="type-body text-muted-foreground">{t("noAttachments")}</p>
        ) : (
          <div className="space-y-2">
            {attachments.map((att) => {
              const Icon = CATEGORY_ICONS[att.category] ?? Paperclip;
              return (
                <div
                  key={att.id}
                  className="flex items-center gap-3 rounded-lg border border-outline-variant bg-surface-container-lowest px-3 py-2 transition-colors hover:bg-surface-container"
                >
                  {/* Icon + label as clickable link */}
                  <a
                    href={att.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex min-w-0 flex-1 items-center gap-2 text-on-surface hover:text-primary transition-colors"
                    title={att.url}
                  >
                    <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate type-body font-medium">
                      {att.label}
                    </span>
                  </a>
                  {/* Category badge */}
                  <span className="shrink-0 rounded-md bg-muted/50 px-1.5 py-0.5 type-label-sm text-muted-foreground">
                    {tCategories(att.category as AttachmentCategory)}
                  </span>
                  {/* Version */}
                  <span className="shrink-0 type-label-sm text-muted-foreground/70 tabular-nums">
                    v{att.version}
                  </span>
                  {/* Actions */}
                  {canEdit && (
                    <div className="flex shrink-0 items-center gap-0.5">
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7"
                        onClick={() => handleEdit(att)}
                        aria-label={t("edit")}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-7 w-7 text-destructive hover:text-destructive"
                        onClick={() => handleDelete(att)}
                        disabled={deleteAttachment.isPending}
                        aria-label={t("delete")}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      {dialogOpen && (
        <AttachmentDialog
          key={editingAttachment?.id ?? "new"}
          projectId={projectId}
          attachment={editingAttachment}
          onClose={() => setDialogOpen(false)}
        />
      )}
    </Card>
  );
}
