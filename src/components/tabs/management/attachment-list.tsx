"use client";

import { useState } from "react";
import { useTranslations } from "next-intl";
import { Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ExternalLinkButton } from "@/components/ui/external-link-button";
import {
  useProjectAttachments,
  useDeleteAttachment,
  type ProjectAttachment,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { AttachmentDialog } from "./attachment-dialog";
import type { AttachmentCategory } from "./types";

const CATEGORY_ICONS: Record<string, typeof Plus> = {
  study: Plus, // will use ExternalLinkButton type instead
  documentation: Plus,
  map: Plus,
};

export function AttachmentList({
  projectId,
  canEdit,
}: {
  projectId: string;
  canEdit: boolean;
}) {
  const t = useTranslations("common.attachments");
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
        <div className="flex items-center justify-between gap-2">
          <CardTitle className="type-title-lg">
            {t("title")}
          </CardTitle>
          {canEdit && (
            <Button variant="outline" size="sm" className="rounded-full gap-1.5" onClick={handleAdd}>
              <Plus className="h-4 w-4" /> {t("add")}
            </Button>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : !attachments || attachments.length === 0 ? (
          <p className="type-body text-muted-foreground py-4">{t("noAttachments")}</p>
        ) : (
          <div className="space-y-2">
            {attachments.map((att) => (
              <div
                key={att.id}
                className="flex items-center gap-2 rounded-lg border border-outline-variant bg-surface-container-lowest p-2.5 transition-colors hover:bg-surface-container"
              >
                <ExternalLinkButton
                  href={att.url}
                  type={att.category as AttachmentCategory}
                  label={att.label}
                  size="sm"
                  className="flex-1 justify-start"
                />
                <span className="type-label-sm text-muted-foreground tabular-nums shrink-0">
                  {t("version")} {att.version}
                </span>
                {canEdit && (
                  <div className="flex items-center gap-1 shrink-0">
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
            ))}
          </div>
        )}
      </CardContent>

      {dialogOpen && (
        <AttachmentDialog
          projectId={projectId}
          attachment={editingAttachment}
          onClose={() => setDialogOpen(false)}
        />
      )}
    </Card>
  );
}
