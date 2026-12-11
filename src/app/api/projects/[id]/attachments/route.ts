import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { z } from "zod";
import { db } from "@/lib/db";
import { logChanges } from "@/lib/audit";
import { requireProjectAccess } from "@/lib/authz";
import { requireUser } from "@/lib/authz";
import {
  parseBody,
  parseParam,
  cuidSchema,
  nonEmptyString,
  optionalNullableString,
} from "@/lib/api-validation";

// =====================================================================
// GET /api/projects/[id]/attachments — seznam projektových příloh
// POST /api/projects/[id]/attachments — vytvořit novou přílohu
// =====================================================================

// Category is a free-text string — built-in categories are defined in
// the frontend (ATTACHMENT_CATEGORIES in types.ts), but users can also
// create custom categories. The DB stores it as String, so we accept
// any non-empty string here.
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

// GET — viewer+ může číst
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("api.errors");
  try {
    const { id: rawId } = await params;
    const idResult = parseParam(cuidSchema, rawId, t);
    if (!idResult.success) return idResult.response;
    const id = idResult.data;

    const access = await requireProjectAccess(id, "viewer");
    if (!access.ok) return access.response;

    const attachments = await db.projectAttachment.findMany({
      where: { projectId: id },
      orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
      select: ATTACHMENT_SELECT,
    });

    return NextResponse.json(attachments);
  } catch (error) {
    console.error("GET attachments error:", error);
    return NextResponse.json(
      { error: t("attachment.fetchFailed") },
      { status: 500 },
    );
  }
}

const createAttachmentBodySchema = z.object({
  category: ATTACHMENT_CATEGORY_SCHEMA.optional(),
  type: ATTACHMENT_TYPE_SCHEMA.optional(),
  label: nonEmptyString.max(200, { message: "attachment.labelRequired" }),
  url: nonEmptyString.max(2000, { message: "attachment.urlRequired" }),
  sortOrder: z.number().int().optional(),
});

// POST — editor+ může vytvářet
export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("api.errors");
  try {
    const { id: rawId } = await params;
    const idResult = parseParam(cuidSchema, rawId, t);
    if (!idResult.success) return idResult.response;
    const id = idResult.data;

    const access = await requireProjectAccess(id, "editor");
    if (!access.ok) return access.response;
    const { user } = access;

    const result = await parseBody(createAttachmentBodySchema, request, t);
    if (!result.success) return result.response;
    const { category, type, label, url, sortOrder } = result.data;

    // Vytvořit přílohu + v1 záznam v historii verzí (transaction)
    const attachment = await db.projectAttachment.create({
      data: {
        projectId: id,
        category: category ?? "other",
        type: type ?? "other",
        label: label.trim(),
        url: url.trim(),
        version: 1,
        createdBy: user.id,
        sortOrder: sortOrder ?? 0,
        versions: {
          create: {
            version: 1,
            url: url.trim(),
            createdBy: user.id,
          },
        },
      },
      select: ATTACHMENT_SELECT,
    });

    // Audit log
    await logChanges(
      id,
      "ProjectAttachment",
      attachment.id,
      "create",
      null,
      { category, type, label, url, version: 1 },
    );

    return NextResponse.json(attachment, { status: 201 });
  } catch (error) {
    console.error("POST attachment error:", error);
    return NextResponse.json(
      { error: t("attachment.createFailed") },
      { status: 500 },
    );
  }
}
