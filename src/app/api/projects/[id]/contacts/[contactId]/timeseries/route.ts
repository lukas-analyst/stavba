import { NextResponse } from "next/server";
import { unstable_cache } from "next/cache";
import { getTranslations } from "next-intl/server";
import { dbRead } from "@/lib/db";
import { requireProjectAccess } from "@/lib/authz";
import { parseParam, cuidSchema } from "@/lib/api-validation";

// =====================================================================
// GET /api/projects/[id]/contacts/[contactId]/timeseries
// ---------------------------------------------------------------------
// Data pro dynamický graf Čas × Finance v detailu kontaktu.
//
// Vrací MINIMÁLNÍ projekce časových záznamů a plateb kontaktu:
//   { entries: [{ date, dateTo, hours }], payments: [{ date, amountConverted }] }
//
// Bucketing (den/měsíc/rok) dělá klient — src/lib/contact-timeseries.ts —
// aby přepínání granularity bylo okamžité bez refetche (viz test C7).
//
// Pravidla (odsouhlaseno):
//   - hours = hodiny na osobu (workerCount se neposílá — graf ho ignoruje)
//   - amountConverted = částka v projektové měně (fallback: amount,
//     pokud konverze chyběla — stejně jako v Payments tabu)
//
// Cache: unstable_cache, tag "contact-stats" (bustovaný při změnách
// kontaktů) + 30s TTL pro změny plateb/času — shodný freshness model
// jako contact-stats endpoint (dnešní statické dlaždice).
// =====================================================================

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string; contactId: string }> },
) {
  const t = await getTranslations("api.errors");
  try {
    const { id: rawProjectId, contactId: rawContactId } = await params;

    const projectResult = parseParam(cuidSchema, rawProjectId, t);
    if (!projectResult.success) return projectResult.response;
    const projectId = projectResult.data;

    const contactResult = parseParam(cuidSchema, rawContactId, t);
    if (!contactResult.success) return contactResult.response;
    const contactId = contactResult.data;

    // Přístup: viewer stačí (graf je read-only i pro hosty).
    const access = await requireProjectAccess(projectId, "viewer");
    if (!access.ok) return access.response;

    // Kontakt musí patřit do projektu — jinak 404 (žádný únik dat
    // mezi projekty, viz testovací sada A3).
    const contact = await dbRead.contact.findFirst({
      where: { id: contactId, projectId },
      select: { id: true },
    });
    if (!contact) {
      return NextResponse.json(
        { error: t("contact.notFound") },
        { status: 404 },
      );
    }

    const data = await getCachedTimeseries(projectId, contactId);
    return NextResponse.json(data);
  } catch (error) {
    console.error("GET contact timeseries error:", error);
    return NextResponse.json(
      { error: t("contact.fetchFailed") },
      { status: 500 },
    );
  }
}

type TimeseriesResult = {
  entries: { date: string; dateTo: string | null; hours: number }[];
  payments: { date: string; amountConverted: number }[];
};

const getCachedTimeseries = unstable_cache(
  async (projectId: string, contactId: string): Promise<TimeseriesResult> => {
    // Časové záznamy kontaktu (jen potřebná pole; workerCount záměrně
    // ne — viz pravidla výše). Filtr přes budgetItem.projectId navíc
    // k contactId = defense in depth.
    const entries = await dbRead.timeEntry.findMany({
      where: {
        contactId,
        budgetItem: { projectId },
      },
      select: { date: true, dateTo: true, hours: true },
      orderBy: { date: "asc" },
    });

    // Platby kontaktu (amountConverted; fallback na amount, pokud
    // konverze chyběla — 0 by graf neopravdu zobrazil).
    const payments = await dbRead.payment.findMany({
      where: {
        contactId,
        budgetItem: { projectId },
      },
      select: { date: true, amount: true, amountConverted: true },
      orderBy: { date: "asc" },
    });

    return {
      entries: entries.map((e) => ({
        date: e.date.toISOString(),
        dateTo: e.dateTo ? e.dateTo.toISOString() : null,
        hours: e.hours,
      })),
      payments: payments.map((p) => ({
        date: p.date.toISOString(),
        amountConverted: p.amountConverted || p.amount,
      })),
    };
  },
  ["contact-timeseries"],
  {
    tags: ["contact-stats"],
    revalidate: 30, // 30 s — shodné s contact-stats (změny plateb/času)
  },
);
