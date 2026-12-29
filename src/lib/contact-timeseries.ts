// =====================================================================
// ContactTimeseries — bucketing pro graf Čas × Finance v detailu kontaktu
// ---------------------------------------------------------------------
// Čistá funkce bez DB a Reactu — testováno v tests/unit/contact-timeseries.test.ts.
//
// Uzavřená pravidla (viz docs/TESTS/contact-timeseries-chart.md):
//   - Hodnoty: čistý součet `hours` (hodiny na osobu, workerCount ignorován),
//     dny = SOUČET ROZSAHŮ položek (překryvy se počítají samostatně),
//     zaplaceno = součet `amountConverted` (projektová měna).
//   - Vícedenní položka přes hranici bucketu: POMĚRNÉ dělení hodin i dnů
//     podle počtu dnů spadajících do každého bucketu.
//   - Rozsah položky je INKLUZIVNÍ (date..dateTo); dateTo=null → 1 den.
//   - Spojitá osa od první do poslední aktivity (včetně dateTo), prázdné
//     buckety mají nuly — žádné díry, osa se netáhne k dnešku.
//   - Bucketing podle UTC kalendářní části data (vstupy jsou ISO stringy
//     z Prisma/JSON serializace — bez konverze do lokální zóny).
// =====================================================================

/** Granularita osy X. */
export type ContactTimeseriesGranularity = "day" | "month" | "year";

/** Časový záznam (minimální projekce TimeEntry). */
export interface ContactTimeseriesEntry {
  /** ISO datum/datetime začátku práce. */
  date: string;
  /** ISO datum/datetime konce práce (null = jednodenní záznam). */
  dateTo: string | null;
  /** Hodiny na osobu (workerCount se v grafu NEpoužívá). */
  hours: number;
}

/** Platba (minimální projekce Payment). */
export interface ContactTimeseriesPayment {
  /** ISO datum/datetime platby. */
  date: string;
  /** Částka převedená do projektové měny. */
  amountConverted: number;
}

/** Jeden bucket výstupní řady. */
export interface ContactTimeseriesBucket {
  /** Klíč bucketu: "2026-03-14" (den) | "2026-03" (měsíc) | "2026" (rok). */
  key: string;
  /** ISO datum prvního dne bucketu (UTC). */
  start: string;
  /** Součet hodin (poměrně dělené přes hranice bucketů). */
  hours: number;
  /** Součet dnů rozsahů položek (poměrně dělené). */
  days: number;
  /** Součet zaplacených částek (amountConverted). */
  paid: number;
}

// ---------------------------------------------------------------------
// Interní pomůcky — vše v UTC „celočíselném" prostoru (počet ms od epochy
// po půlnoci UTC), abychom se vyhnuli problémům s DST a lokálními zónami.
// ---------------------------------------------------------------------

const MS_PER_DAY = 86_400_000;

/** Kalendářní den jako UTC epoch (půlnoc UTC). */
function dayUtc(iso: string): number {
  return Date.UTC(
    Number(iso.slice(0, 4)),
    Number(iso.slice(5, 7)) - 1,
    Number(iso.slice(8, 10)),
  );
}

/** Přičtení N dnů k UTC dni (epoch). */
function addDays(day: number, n: number): number {
  return day + n * MS_PER_DAY;
}

/** Počet dní mezi dvěma UTC dny (inkluzivně: 10.–14. 2. → 5). */
function inclusiveDays(from: number, to: number): number {
  return Math.round((to - from) / MS_PER_DAY) + 1;
}

/** Klíč bucketu podle granularity z UTC dne (epoch). */
function bucketKey(day: number, granularity: ContactTimeseriesGranularity): string {
  const d = new Date(day);
  const y = d.getUTCFullYear();
  if (granularity === "year") return String(y);
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  if (granularity === "month") return `${y}-${m}`;
  const dayOfMonth = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${dayOfMonth}`;
}

/** Začátek bucketu (UTC epoch) obsahující daný den. */
function bucketStart(day: number, granularity: ContactTimeseriesGranularity): number {
  const d = new Date(day);
  const y = d.getUTCFullYear();
  if (granularity === "year") return Date.UTC(y, 0, 1);
  if (granularity === "month") return Date.UTC(y, d.getUTCMonth(), 1);
  return day;
}

/** Následující bucket po daném začátku (UTC epoch). */
function nextBucketStart(start: number, granularity: ContactTimeseriesGranularity): number {
  const d = new Date(start);
  if (granularity === "year") return Date.UTC(d.getUTCFullYear() + 1, 0, 1);
  if (granularity === "month") {
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }
  return addDays(start, 1);
}

/** Iterátor spojitou řadou bucketů [fromStart, toStart] (včetně mezí). */
function* bucketRange(
  fromStart: number,
  toStart: number,
  granularity: ContactTimeseriesGranularity,
): Generator<number> {
  let cursor = fromStart;
  while (cursor <= toStart) {
    yield cursor;
    cursor = nextBucketStart(cursor, granularity);
  }
}

// ---------------------------------------------------------------------
// Hlavní funkce
// ---------------------------------------------------------------------

/**
 * Agreguje časové záznamy a platky kontaktu do spojité řady bucketů.
 *
 * @param entries   časové záznamy kontaktu (libovolné pořadí)
 * @param payments  platby kontaktu (libovolné pořadí)
 * @param granularity granularita osy X (day | month | year)
 * @returns chronologicky seřazená spojitá řada bucketů; prázdné pole pro
 *          prázdné vstupy.
 */
export function bucketContactTimeseries(
  entries: ContactTimeseriesEntry[],
  payments: ContactTimeseriesPayment[],
  granularity: ContactTimeseriesGranularity,
): ContactTimeseriesBucket[] {
  if (entries.length === 0 && payments.length === 0) return [];

  // --- 1) Normalizace záznamů na UTC dny + určení rozsahu osy ---
  let minDay = Infinity;
  let maxDay = -Infinity;

  type NormEntry = { from: number; to: number; dayCount: number; hoursPerDay: number };
  const normEntries: NormEntry[] = entries.map((e) => {
    const from = dayUtc(e.date);
    // Defenzivně: dateTo < date nebo null → jednodenní záznam.
    const toDate = e.dateTo ? dayUtc(e.dateTo) : from;
    const to = toDate >= from ? toDate : from;
    const dayCount = inclusiveDays(from, to);
    const hoursPerDay = (e.hours ?? 0) / dayCount;

    if (from < minDay) minDay = from;
    if (to > maxDay) maxDay = to;

    return { from, to, dayCount, hoursPerDay };
  });

  const normPayments = payments.map((p) => {
    const day = dayUtc(p.date);
    if (day < minDay) minDay = day;
    if (day > maxDay) maxDay = day;
    return { day, amount: p.amountConverted ?? 0 };
  });

  // --- 2) Alokace spojité řady bucketů (nuly) ---
  const fromStart = bucketStart(minDay, granularity);
  const toStart = bucketStart(maxDay, granularity);

  const buckets = new Map<string, ContactTimeseriesBucket>();
  const starts: number[] = [];
  for (const start of bucketRange(fromStart, toStart, granularity)) {
    const key = bucketKey(start, granularity);
    const isoStart = new Date(start).toISOString().slice(0, 10);
    buckets.set(key, { key, start: isoStart, hours: 0, days: 0, paid: 0 });
    starts.push(start);
  }

  const keyOfDay = (day: number) => bucketKey(bucketStart(day, granularity), granularity);

  // --- 3) Rozdělení časových záznamů po dnech (poměrné dělení) ---
  for (const ne of normEntries) {
    // Den po dni od `from` do `to`; každý den přispěje hoursPerDay a 1 dnem
    // do bucketu, do kterého spadá. To přirozeně řeší:
    //   - překroky měsíců/roků (poměrné dělení),
    //   - definici dnů B (součet rozsahů — překryvy mezi položkami se
    //     sčítají, protože každá položka přidává své dny nezávisle),
    //   - jednodenní záznamy (jeden den).
    for (let day = ne.from; day <= ne.to; day = addDays(day, 1)) {
      const b = buckets.get(keyOfDay(day));
      if (!b) continue; // nemělo by nastat (osa pokrývá from..to)
      b.hours += ne.hoursPerDay;
      b.days += 1;
    }
  }

  // --- 4) Platby: celá částka do bucketu svého data ---
  for (const np of normPayments) {
    const b = buckets.get(keyOfDay(np.day));
    if (!b) continue;
    b.paid += np.amount;
  }

  // --- 5) Výstup: chronologicky (starts jsou generovány vzestupně) ---
  return starts.map((s) => buckets.get(bucketKey(s, granularity))!);
}
