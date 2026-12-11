import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { logChanges } from "@/lib/audit";
import { requireProjectAccess } from "@/lib/authz";
import {
  parseBody,
  parseParam,
  cuidSchema,
  nonEmptyString,
} from "@/lib/api-validation";

// =====================================================================
// PATCH /api/attachments/[id] — aktualizovat přílohu
// DELETE /api/attachments/[id] — smazat přílohu
// =====================================================================

// Category is a free-text string — accepts any non-empty string
// (built-in categories + custom user-created categories).
const ATTACHMENT_CATEGORY_SCHEMA = z.string().trim().min(1).max(100);
const ATTACHMENT_TYPE_SCHEMA = z.string().trim().min(1).max(50);

const ATTACHMENT_SELECT = {
  id: true,
  projectId: true,
  category: true,
  type: true,
  label: true,
  url: true,
  version: true,
  createdBy: true,
  sortOrder: true,
  createdAt: true,
  updatedAt: true,
  versions: {
    select: {
      id: true,
      version: true,
      url: true,
      createdBy: true,
      createdAt: true,
    },
    orderBy: { version: "desc" as const },
  },
} as const;

const patchAttachmentBodySchema = z.object({
  label: nonEmptyString.max(200).optional(),
  category: ATTACHMENT_CATEGORY_SCHEMA.optional(),
  type: ATTACHMENT_TYPE_SCHEMA.optional(),
  url: nonEmptyString.max(2000).optional(),
  sortOrder: z.number().int().optional(),
});

// PATCH — editor+ může upravovat
export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("api.errors");
  try {
    const { id: rawId } = await params;
    const idResult = parseParam(cuidSchema, rawId, t);
    if (!idResult.success) return idResult.response;
    const id = idResult.data;

    // Najít existující přílohu (pro projectId + auth)
    const existing = await db.projectAttachment.findUnique({
      where: { id },
      select: { projectId: true, label: true, category: true, type: true, url: true, version: true, sortOrder: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: t("attachment.notFound") },
        { status: 404 },
      );
    }

    const access = await requireProjectAccess(existing.projectId, "editor");
    if (!access.ok) return access.response;
    const { user } = access;

    const result = await parseBody(patchAttachmentBodySchema, request, t);
    if (!result.success) return result.response;
    const { label, category, type, url, sortOrder } = result.data;

    const updateData: Record<string, unknown> = {};
    if (label !== undefined) updateData.label = label.trim();
    if (category !== undefined) updateData.category = category;
    if (type !== undefined) updateData.type = type;
    if (sortOrder !== undefined) updateData.sortOrder = sortOrder;

    // Pokud se mění URL → vytvořit novou verzi (version++)
    if (url !== undefined && url.trim() !== existing.url) {
      const newVersion = existing.version + 1;
      updateData.url = url.trim();
      updateData.version = newVersion;

      const updated = await db.projectAttachment.update({
        where: { id },
        data: {
          ...updateData,
          versions: {
            create: {
              version: newVersion,
              url: url.trim(),
              createdBy: user.id,
            },
          },
        },
        select: ATTACHMENT_SELECT,
      });

      await logChanges(
        existing.projectId,
        "ProjectAttachment",
        id,
        "update",
        { url: existing.url, version: existing.version },
        { url: url.trim(), version: newVersion },
      );

      return NextResponse.json(updated);
    }

    // Bez změny URL — updatovat pouze label/category/sortOrder
    if (Object.keys(updateData).length === 0) {
      return NextResponse.json(
        await db.projectAttachment.findUnique({ where: { id }, select: ATTACHMENT_SELECT }),
      );
    }

    const updated = await db.projectAttachment.update({
      where: { id },
      data: updateData,
      select: ATTACHMENT_SELECT,
    });

    await logChanges(
      existing.projectId,
      "ProjectAttachment",
      id,
      "update",
      { label: existing.label, category: existing.category, type: existing.type },
      { label, category, type },
    );

    return NextResponse.json(updated);
  } catch (error) {
    console.error("PATCH attachment error:", error);
    return NextResponse.json(
      { error: t("attachment.updateFailed") },
      { status: 500 },
    );
  }
}

// DELETE — editor+ může mazat
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("api.errors");
  try {
    const { id: rawId } = await params;
    const idResult = parseParam(cuidSchema, rawId, t);
    if (!idResult.success) return idResult.response;
    const id = idResult.data;

    const existing = await db.projectAttachment.findUnique({
      where: { id },
      select: { projectId: true, label: true, category: true, url: true },
    });
    if (!existing) {
      return NextResponse.json(
        { error: t("attachment.notFound") },
        { status: 404 },
      );
    }

    const access = await requireProjectAccess(existing.projectId, "editor");
    if (!access.ok) return access.response;

    await db.projectAttachment.delete({ where: { id } });

    await logChanges(
      existing.projectId,
      "ProjectAttachment",
      id,
      "delete",
      { label: existing.label, category: existing.category, url: existing.url },
      null,
    );

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("DELETE attachment error:", error);
    return NextResponse.json(
      { error: t("attachment.deleteFailed") },
      { status: 500 },
    );
  }
}
