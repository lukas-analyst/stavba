"use client";

import { useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Plus, Pencil, Trash2, Loader2, Paperclip, Compass, FileText, MapPin, UtensilsCrossed, Bath, Zap, Pipette, Droplets, Network, Thermometer, ExternalLink, Building2, FileCheck, Gauge, Flame, ShieldCheck, Camera, FileSignature, Receipt, Layers, SquareStack, BrickWall, Shield, CornerDownRight, Sun, Home, Wind, CircleDot, RectangleHorizontal, DoorOpen } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  useProjectAttachments,
  useDeleteAttachment,
  type ProjectAttachment,
} from "@/lib/api";
import { toast } from "sonner";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";
import { AttachmentDialog } from "./attachment-dialog";
import type { AttachmentCategory } from "./types";
import type { Locale } from "@/i18n/config";

// Category → icon mapping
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

export function AttachmentList({
  projectId,
  canEdit,
}: {
  projectId: string;
  canEdit: boolean;
}) {
  const t = useTranslations("common.attachments");
  const tCategories = useTranslations("common.attachments.categories");
  const locale = useLocale() as Locale;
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
      <CardContent>
        {isLoading ? (
          <div className="flex items-center justify-center py-6">
            <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
          </div>
        ) : !attachments || attachments.length === 0 ? (
          <p className="type-body text-muted-foreground py-4">{t("noAttachments")}</p>
        ) : (
          <div className="overflow-x-auto scrollbar-thin rounded-lg border border-outline-variant">
            <Table>
              <TableHeader>
                <TableRow className="bg-surface-container-high">
                  <TableHead className="type-label font-medium text-on-surface-variant">{t("label.name")}</TableHead>
                  <TableHead className="type-label font-medium text-on-surface-variant whitespace-nowrap">{t("label.category")}</TableHead>
                  <TableHead className="type-label font-medium text-on-surface-variant text-center whitespace-nowrap">{t("version")}</TableHead>
                  <TableHead className="type-label font-medium text-on-surface-variant whitespace-nowrap">{t("label.date")}</TableHead>
                  {canEdit && (
                    <TableHead className="type-label font-medium text-on-surface-variant text-right whitespace-nowrap">{t("label.actions")}</TableHead>
                  )}
                </TableRow>
              </TableHeader>
              <TableBody>
                {attachments.map((att) => {
                  const Icon = CATEGORY_ICONS[att.category] ?? Paperclip;
                  return (
                    <TableRow key={att.id} className="hover:bg-surface-container">
                      {/* Název — klikatelný odkaz */}
                      <TableCell className="py-2.5">
                        <a
                          href={att.url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 text-on-surface hover:text-primary transition-colors"
                          title={att.url}
                        >
                          <Icon className="h-4 w-4 shrink-0 text-muted-foreground" />
                          <span className="truncate type-body font-medium">{att.label}</span>
                          <ExternalLink className="h-3 w-3 shrink-0 text-muted-foreground/60" />
                        </a>
                      </TableCell>
                      {/* Kategorie */}
                      <TableCell className="py-2.5 whitespace-nowrap">
                        <span className="rounded-md bg-muted/50 px-1.5 py-0.5 type-label-sm text-muted-foreground">
                          {tCategories(att.category as AttachmentCategory)}
                        </span>
                      </TableCell>
                      {/* Verze */}
                      <TableCell className="py-2.5 text-center type-label-sm text-muted-foreground/70 tabular-nums whitespace-nowrap">
                        v{att.version}
                      </TableCell>
                      {/* Datum */}
                      <TableCell className="py-2.5 type-label-sm text-muted-foreground tabular-nums whitespace-nowrap">
                        {formatDate(att.updatedAt, undefined, locale)}
                      </TableCell>
                      {/* Akce */}
                      {canEdit && (
                        <TableCell className="py-2.5 text-right whitespace-nowrap">
                          <div className="flex items-center justify-end gap-0.5">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => handleEdit(att)}
                              aria-label={t("edit")}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </Button>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-destructive hover:text-destructive"
                              onClick={() => handleDelete(att)}
                              disabled={deleteAttachment.isPending}
                              aria-label={t("delete")}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </div>
                        </TableCell>
                      )}
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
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
