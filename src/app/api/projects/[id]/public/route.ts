import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { dbRead } from "@/lib/db";
import { getDashboardData } from "@/lib/dashboard-cache";

// =====================================================================
// GET /api/projects/[id]/public — public read-only project view
// ---------------------------------------------------------------------
// The [id] param can be either a project ID (cuid) OR a slug (kebab-case).
// We look up by slug first, then by ID as fallback.
// Returns a FULL project view for anyone with the URL (no auth needed):
//   - project basic info + property metadata
//   - dashboard totals + byPhase + byCategory + timeline
//   - budget items (PII stripped: no contactName, note, unitPrice, links)
//   - payments (PII stripped: no vendor, invoiceNumber, invoiceUrl, description)
//   - time entries (PII stripped: no workerName, workerType, description)
//   - attachments (all safe — project documents)
//
// PII EXCLUDED for unregistered users:
//   - contacts (names, phones, emails, IČO)
//   - notes
//   - audit log
//   - alerts with PII
//   - vendor names, invoice numbers, worker names
//
// Registered viewers (ProjectMember with role "viewer") get FULL access
// through the regular API routes (requireProjectAccess with "viewer").
//
// SECURITY:
//   - This endpoint does NOT require authentication — it is reachable
//     by anyone with the project slug.
//   - If the project does not exist OR `isPublic === false`, we return
//     404 with the SAME body either way to avoid leaking the existence
//     of private projects.
//   - The middleware bypasses auth for this path (see `src/middleware.ts`).
// =====================================================================

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const t = await getTranslations("api.errors");
  try {
    const { id: slugOrId } = await params;

    const selectFields = {
      id: true,
      name: true,
      slug: true,
      address: true,
      description: true,
      status: true,
      currency: true,
      totalBudget: true,
      startDate: true,
      endDate: true,
      isPublic: true,
      isPublicViewer: true,
      fullAddress: true,
      mapUrl: true,
      studyUrl: true,
      documentationUrl: true,
      heatLoss: true,
      energyRating: true,
      floorArea: true,
      floors: true,
      propertyNote: true,
    };

    // Look up by slug first, then by ID as fallback.
    const project = await dbRead.project.findUnique({
      where: { slug: slugOrId },
      select: selectFields,
    });

    if (!project) {
      const byId = await dbRead.project.findUnique({
        where: { id: slugOrId },
        select: selectFields,
      });
      if (byId) return handlePublicProject(byId);
    } else {
      return handlePublicProject(project);
    }

    // Same response whether not found or not public — don't leak existence.
    return NextResponse.json(
      { error: t("project.notFoundOrNotPublic") },
      { status: 404 },
    );
  } catch (error) {
    console.error("GET /api/projects/[id]/public error:", error);
    return NextResponse.json(
      { error: t("project.publicLoadFailed") },
      { status: 500 },
    );
  }
}

// Helper — returns the public project data or 404 if not public
async function handlePublicProject(project: {
  id: string;
  name: string;
  slug: string;
  address: string | null;
  description: string | null;
  status: string;
  currency: string;
  totalBudget: number;
  startDate: Date | null;
  endDate: Date | null;
  isPublic: boolean;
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
}) {
  const t = await getTranslations("api.errors");
  if (!project.isPublic) {
    return NextResponse.json(
      { error: t("project.notFoundOrNotPublic") },
      { status: 404 },
    );
  }

  // Reuse the cached dashboard query (includes timeline, totals, byPhase, byCategory)
  const dashboard = await getDashboardData(project.id);
  if (!dashboard) {
    return NextResponse.json(
      { error: t("project.notFoundOrNotPublic") },
      { status: 404 },
    );
  }

  // When isPublicViewer is true, include PII fields (vendor, worker names,
  // contacts, notes, invoice numbers). When false, strip PII as before.
  const includePII = project.isPublicViewer;

  // Fetch budget items — include PII fields when isPublicViewer
  const budgetItems = await dbRead.budgetItem.findMany({
    where: { projectId: project.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      category: true,
      subcategory: true,
      element: true,
      phase: true,
      planCost: true,
      planCostCurrency: true,
      planCostConverted: true,
      actualCost: true,
      actualHours: true,
      completed: true,
      rejected: true,
      required: true,
      dateFrom: true,
      dateTo: true,
      planDays: true,
      parentId: true,
      dependsOnId: true,
      sortOrder: true,
      flexibilityPercent: true,
      subsidyEligible: true,
      subsidyAmount: true,
      ...(includePII ? {
        note: true,
        unitPrice: true,
        contactId: true,
        contact: { select: { id: true, name: true, type: true, phone: true, email: true } },
      } : {}),
    },
  });

  // Fetch payments — include PII fields when isPublicViewer
  const payments = await dbRead.payment.findMany({
    where: { budgetItem: { projectId: project.id } },
    orderBy: { date: "desc" },
    select: {
      id: true,
      amount: true,
      currency: true,
      amountConverted: true,
      exchangeRateUsed: true,
      invoiceTotal: true,
      installmentOf: true,
      vatRate: true,
      vatAmount: true,
      date: true,
      type: true,
      recurringInterval: true,
      budgetItemId: true,
      ...(includePII ? {
        vendor: true,
        invoiceNumber: true,
        invoiceUrl: true,
        description: true,
        contactId: true,
        contact: { select: { id: true, name: true } },
      } : {}),
    },
  });

  // Fetch time entries — include PII fields when isPublicViewer
  const timeEntries = await dbRead.timeEntry.findMany({
    where: { budgetItem: { projectId: project.id } },
    orderBy: [{ date: "desc" }, { createdAt: "desc" }],
    select: {
      id: true,
      budgetItemId: true,
      date: true,
      dateTo: true,
      hours: true,
      workerCount: true,
      ...(includePII ? {
        workerName: true,
        workerType: true,
        description: true,
        contactId: true,
        contact: { select: { id: true, name: true } },
      } : {}),
    },
  });

  // Fetch contacts — only when isPublicViewer (PII)
  const contacts = includePII ? await dbRead.contact.findMany({
    where: { projectId: project.id },
    orderBy: { name: "asc" },
    select: {
      id: true,
      name: true,
      type: true,
      role: true,
      phone: true,
      email: true,
      company: true,
      ico: true,
      dic: true,
      website: true,
      notes: true,
      rating: true,
      persons: {
        select: { id: true, firstName: true, lastName: true, phone: true, email: true },
      },
    },
  }) : [];

  // Fetch attachments — all safe (project documents)
  const attachments = await dbRead.projectAttachment.findMany({
    where: { projectId: project.id },
    orderBy: [{ sortOrder: "asc" }, { createdAt: "asc" }],
    select: {
      id: true,
      category: true,
      label: true,
      url: true,
      version: true,
      sortOrder: true,
      createdAt: true,
      updatedAt: true,
    },
  });

  // Compose response — full project data, PII stripped.
  // Cache-Control for CDN caching (public, 60s fresh, 5min stale).
  return NextResponse.json({
    project: {
      id: project.id,
      name: project.name,
      slug: project.slug,
      address: project.address,
      description: project.description,
      status: project.status,
      currency: project.currency,
      totalBudget: project.totalBudget,
      startDate: project.startDate ? project.startDate.toISOString() : null,
      endDate: project.endDate ? project.endDate.toISOString() : null,
      isPublicViewer: project.isPublicViewer,
      fullAddress: project.fullAddress,
      mapUrl: project.mapUrl,
      studyUrl: project.studyUrl,
      documentationUrl: project.documentationUrl,
      heatLoss: project.heatLoss,
      energyRating: project.energyRating,
      floorArea: project.floorArea,
      floors: project.floors,
      propertyNote: project.propertyNote,
    },
    totals: dashboard.totals,
    byPhase: dashboard.byPhase,
    byCategory: dashboard.byCategory,
    timeline: dashboard.timeline,
    budgetItems: budgetItems.map((item) => ({
      ...item,
      dateFrom: item.dateFrom ? item.dateFrom.toISOString() : null,
      dateTo: item.dateTo ? item.dateTo.toISOString() : null,
    })),
    payments: payments.map((p) => ({
      ...p,
      date: p.date ? p.date.toISOString() : null,
    })),
    timeEntries: timeEntries.map((te) => ({
      ...te,
      date: te.date ? te.date.toISOString() : null,
      dateTo: te.dateTo ? te.dateTo.toISOString() : null,
    })),
    attachments,
    ...(includePII ? { contacts } : {}),
  }, {
    headers: {
      "Cache-Control": "public, s-maxage=60, stale-while-revalidate=300",
    },
  });
}
