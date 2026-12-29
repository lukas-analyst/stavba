/// <reference types="bun-types" />
// =====================================================================
// Unit testy: bucketContactTimeseries
// ---------------------------------------------------------------------
// Čistá funkce pro graf v detailu kontaktu (Čas × Finance).
// Testy definují kontrakt PŘED implementací (TDD — fáze "red").
// Implementace: src/lib/contact-timeseries.ts
//
// Uzavřená pravidla (odsouhlaseno s uživatelem):
//   - Hodiny: čistý součet `hours` (hodiny na osobu), workerCount se IGNORUJE.
//   - Dny: SOUČET ROZSAHŮ položek (definice B) — překryvy se počítají
//     samostatně (dvě položky ve stejný den = 2 dny).
//   - Vícedenní položka přes hranici bucketu: POMĚRNÉ dělení podle počtu
//     dnů v každém bucketu (platí pro hodiny i dny).
//   - Rozsah položky je INKLUZIVNÍ (date..dateTo), dateTo=null → 1 den.
//   - Platby: celá amountConverted do bucketu podle data platby.
//   - Nulové buckety: spojitá osa od první do poslední aktivity
//     (poslední aktivita zahrnuje i dateTo), bez děr, bez tažení k dnešku.
//   - Bucketing podle UTC kalendářní části data (vstup jsou ISO stringy
//     z Prisma/JSON serializace).
//   - Prázdný vstup → prázdné pole.
// =====================================================================

import { describe, test, expect } from "bun:test";
import {
  bucketContactTimeseries,
  type ContactTimeseriesBucket,
  type ContactTimeseriesEntry,
  type ContactTimeseriesPayment,
} from "@/lib/contact-timeseries";

// --- Pomocné konstruktory (čitelnější testy) ---

function entry(
  date: string,
  hours: number,
  dateTo: string | null = null,
): ContactTimeseriesEntry {
  return { date, dateTo, hours };
}

function payment(date: string, amountConverted: number): ContactTimeseriesPayment {
  return { date, amountConverted };
}

/** Převod výsledku na Mapu podle klíče bucketu pro snadné aserce. */
function byKey(buckets: ContactTimeseriesBucket[]): Map<string, ContactTimeseriesBucket> {
  return new Map(buckets.map((b) => [b.key, b]));
}

/** Klíče bucketů v pořadí (pro kontrolu spojitosti a seřazení). */
function keys(buckets: ContactTimeseriesBucket[]): string[] {
  return buckets.map((b) => b.key);
}

// =====================================================================
// 1. Základní přiřazení do bucketů
// =====================================================================
describe("bucketContactTimeseries — přiřazení do bucketů", () => {
  test("jednodenní záznam: hodiny i 1 den spadají do svého měsíce", () => {
    const result = bucketContactTimeseries(
      [entry("2026-03-14", 8)],
      [],
      "month",
    );
    const map = byKey(result);
    expect(map.get("2026-03")?.hours).toBe(8);
    expect(map.get("2026-03")?.days).toBe(1);
    expect(map.get("2026-03")?.paid).toBe(0);
  });

  test("dateTo === date se chová jako jednodenní záznam", () => {
    const result = bucketContactTimeseries(
      [entry("2026-03-14", 6, "2026-03-14")],
      [],
      "month",
    );
    const b = byKey(result).get("2026-03");
    expect(b?.hours).toBe(6);
    expect(b?.days).toBe(1);
  });

  test("platba: amountConverted spadá celá do bucketu svého data", () => {
    const result = bucketContactTimeseries(
      [],
      [payment("2026-03-20", 12500)],
      "month",
    );
    const map = byKey(result);
    expect(map.get("2026-03")?.paid).toBe(12500);
    expect(map.get("2026-03")?.hours).toBe(0);
    expect(map.get("2026-03")?.days).toBe(0);
  });

  test("prázdné vstupy vracejí prázdné pole", () => {
    expect(bucketContactTimeseries([], [], "month")).toEqual([]);
    expect(bucketContactTimeseries([], [], "day")).toEqual([]);
    expect(bucketContactTimeseries([], [], "year")).toEqual([]);
  });

  test("roční granularita: záznam přes více měsíců v témže roce zůstává v jednom roce", () => {
    const result = bucketContactTimeseries(
      [entry("2026-03-25", 40, "2026-04-05")],
      [payment("2026-07-01", 9000)],
      "year",
    );
    expect(result).toHaveLength(1);
    expect(result[0].key).toBe("2026");
    // 12 dní (25.3.–5.4. inkluzivně), 40 h, 9 000 Kč — vše v roce 2026
    expect(result[0].hours).toBe(40);
    expect(result[0].days).toBe(12);
    expect(result[0].paid).toBe(9000);
  });

  test("bucket má správný klíč a start podle granularity", () => {
    const month = bucketContactTimeseries([entry("2026-03-14", 8)], [], "month")[0];
    expect(month.key).toBe("2026-03");
    expect(month.start).toBe("2026-03-01");

    const day = bucketContactTimeseries([entry("2026-03-14", 8)], [], "day")[0];
    expect(day.key).toBe("2026-03-14");
    expect(day.start).toBe("2026-03-14");

    const year = bucketContactTimeseries([entry("2026-03-14", 8)], [], "year")[0];
    expect(year.key).toBe("2026");
    expect(year.start).toBe("2026-01-01");
  });
});

// =====================================================================
// 2. Počet dnů — definice B (součet rozsahů položek)
// =====================================================================
describe("bucketContactTimeseries — počet dnů (součet rozsahů)", () => {
  test("vícedenní položka v jednom měsíci: dny = délka rozsahu včetně obou dnů", () => {
    // 10.–14. 2. = 5 dní (10, 11, 12, 13, 14)
    const result = bucketContactTimeseries(
      [entry("2026-02-10", 40, "2026-02-14")],
      [],
      "month",
    );
    const b = byKey(result).get("2026-02");
    expect(b?.days).toBe(5);
    expect(b?.hours).toBe(40);
  });

  test("dvě položky ve stejný den se počítají samostatně (překryv = 2 dny)", () => {
    const result = bucketContactTimeseries(
      [entry("2026-02-10", 4), entry("2026-02-10", 4)],
      [],
      "month",
    );
    const b = byKey(result).get("2026-02");
    expect(b?.days).toBe(2);
    expect(b?.hours).toBe(8);
  });

  test("jednodenní položka = přesně 1 den", () => {
    const result = bucketContactTimeseries([entry("2026-02-10", 8)], [], "month");
    expect(byKey(result).get("2026-02")?.days).toBe(1);
  });
});

// =====================================================================
// 3. Poměrné dělení přes hranici měsíce
// =====================================================================
describe("bucketContactTimeseries — poměrné dělení přes hranici měsíce", () => {
  test("25. 2. – 5. 3. 2026 (nepřestupný rok), 90 h → únor 40 h / březen 50 h", () => {
    // Únor: 25, 26, 27, 28 = 4 dny; Březen: 1.–5. = 5 dní; celkem 9 dní.
    // 90 h / 9 dní = 10 h/den → únor 4×10 = 40 h, březen 5×10 = 50 h.
    const result = bucketContactTimeseries(
      [entry("2026-02-25", 90, "2026-03-05")],
      [],
      "month",
    );
    const map = byKey(result);
    expect(map.get("2026-02")?.hours).toBe(40);
    expect(map.get("2026-02")?.days).toBe(4);
    expect(map.get("2026-03")?.hours).toBe(50);
    expect(map.get("2026-03")?.days).toBe(5);
  });

  test("přestupný rok 2024: 25. 2. – 5. 3., 90 h → únor 45 h / březen 45 h", () => {
    // Únor 2024 má 29 dní: 25.–29. 2. = 5 dní; březen 1.–5. = 5 dní; celkem 10.
    // 90 h / 10 dní = 9 h/den → oba měsíce po 45 h.
    const result = bucketContactTimeseries(
      [entry("2024-02-25", 90, "2024-03-05")],
      [],
      "month",
    );
    const map = byKey(result);
    expect(map.get("2024-02")?.hours).toBe(45);
    expect(map.get("2024-02")?.days).toBe(5);
    expect(map.get("2024-03")?.hours).toBe(45);
    expect(map.get("2024-03")?.days).toBe(5);
  });

  test("překrok roku: 28. 12. 2025 – 3. 1. 2026, 84 h → prosinec 48 h / leden 36 h", () => {
    // Prosinec: 28.–31. = 4 dny; leden: 1.–3. = 3 dny; celkem 7 dní.
    // 84 h / 7 = 12 h/den → prosinec 4×12 = 48 h, leden 3×12 = 36 h.
    const result = bucketContactTimeseries(
      [entry("2025-12-28", 84, "2026-01-03")],
      [],
      "month",
    );
    const map = byKey(result);
    expect(map.get("2025-12")?.hours).toBe(48);
    expect(map.get("2025-12")?.days).toBe(4);
    expect(map.get("2026-01")?.hours).toBe(36);
    expect(map.get("2026-01")?.days).toBe(3);
  });

  test("poměrné dělení zachovává celkové hodiny (reálné zlomky)", () => {
    // 100 h přes 3 dny = 33,3 h/den — kontrola, že součet je přesný (floating).
    const result = bucketContactTimeseries(
      [entry("2026-02-27", 100, "2026-03-01")],
      [],
      "month",
    );
    const total = result.reduce((acc, b) => acc + b.hours, 0);
    expect(total).toBeCloseTo(100, 6);
    expect(result.reduce((acc, b) => acc + b.days, 0)).toBe(3);
  });
});

// =====================================================================
// 4. Granularita DEN
// =====================================================================
describe("bucketContactTimeseries — granularita den", () => {
  test("vícedenní položka se dělí rovnoměrně po dnech (90 h / 9 dní = 10 h na den)", () => {
    const result = bucketContactTimeseries(
      [entry("2026-02-25", 90, "2026-03-05")],
      [],
      "day",
    );
    expect(result).toHaveLength(9);
    for (const b of result) {
      expect(b.hours).toBeCloseTo(10, 6);
      expect(b.days).toBe(1);
      expect(b.paid).toBe(0);
    }
  });

  test("dny mezi dvěma aktivitami se doplní nulami (spojitá osa)", () => {
    const result = bucketContactTimeseries(
      [entry("2026-02-10", 8), entry("2026-02-14", 6)],
      [],
      "day",
    );
    // 10.–14. 2. = 5 bucketů: 2 s daty, 3 nulové
    expect(result).toHaveLength(5);
    expect(keys(result)).toEqual([
      "2026-02-10",
      "2026-02-11",
      "2026-02-12",
      "2026-02-13",
      "2026-02-14",
    ]);
    const map = byKey(result);
    expect(map.get("2026-02-10")?.hours).toBe(8);
    expect(map.get("2026-02-11")?.hours).toBe(0);
    expect(map.get("2026-02-12")?.hours).toBe(0);
    expect(map.get("2026-02-13")?.hours).toBe(0);
    expect(map.get("2026-02-14")?.hours).toBe(6);
  });
});

// =====================================================================
// 5. Nulové buckety a rozsah osy
// =====================================================================
describe("bucketContactTimeseries — spojitá osa a nulové buckety", () => {
  test("měsíc bez aktivity mezi dvěma aktivitami má nuly", () => {
    const result = bucketContactTimeseries(
      [entry("2026-01-15", 10)],
      [payment("2026-03-10", 5000)],
      "month",
    );
    expect(keys(result)).toEqual(["2026-01", "2026-02", "2026-03"]);
    const feb = byKey(result).get("2026-02");
    expect(feb?.hours).toBe(0);
    expect(feb?.days).toBe(0);
    expect(feb?.paid).toBe(0);
  });

  test("osa končí poslední aktivitou — netáhne se k dnešku", () => {
    // Data v minulosti (2024); pokud by osa běžela k dnešku, byl by výsledek
    // desítky měsíců dlouhý.
    const result = bucketContactTimeseries(
      [entry("2024-05-10", 8), entry("2024-06-02", 4)],
      [],
      "month",
    );
    expect(keys(result)).toEqual(["2024-05", "2024-06"]);
  });

  test("dateTo prodlužuje osu — položka končící v únoru vytvoří únorový bucket", () => {
    const result = bucketContactTimeseries(
      [entry("2026-01-28", 56, "2026-02-03")],
      [],
      "month",
    );
    expect(keys(result)).toEqual(["2026-01", "2026-02"]);
  });

  test("platba prodlužuje rozsah osy (záznam v lednu, platba v červnu)", () => {
    const result = bucketContactTimeseries(
      [entry("2026-01-15", 10)],
      [payment("2026-06-10", 5000)],
      "month",
    );
    expect(keys(result)).toEqual([
      "2026-01",
      "2026-02",
      "2026-03",
      "2026-04",
      "2026-05",
      "2026-06",
    ]);
    // Únor–květen jsou nulové
    for (const k of ["2026-02", "2026-03", "2026-04", "2026-05"]) {
      const b = byKey(result).get(k);
      expect(b?.hours).toBe(0);
      expect(b?.days).toBe(0);
      expect(b?.paid).toBe(0);
    }
  });

  test("pouze platba → jediný bucket s paid, hodiny a dny nulové", () => {
    const result = bucketContactTimeseries(
      [],
      [payment("2026-05-05", 7500)],
      "month",
    );
    expect(result).toHaveLength(1);
    expect(result[0].key).toBe("2026-05");
    expect(result[0].paid).toBe(7500);
    expect(result[0].hours).toBe(0);
    expect(result[0].days).toBe(0);
  });
});

// =====================================================================
// 6. Sčítání více zdrojů
// =====================================================================
describe("bucketContactTimeseries — sčítání položek a plateb", () => {
  test("více záznamů i plateb ve stejném bucketu se sčítá", () => {
    const result = bucketContactTimeseries(
      [entry("2026-03-02", 8), entry("2026-03-20", 6, "2026-03-22")],
      [payment("2026-03-05", 1000), payment("2026-03-25", 2500)],
      "month",
    );
    expect(result).toHaveLength(1);
    const b = result[0];
    expect(b.hours).toBe(14);
    // 1 + 3 dny = 4 (definice B, rozsahy se nepřekrývají)
    expect(b.days).toBe(4);
    expect(b.paid).toBe(3500);
  });

  test("buckety jsou chronologicky vzestupně seřazené", () => {
    const result = bucketContactTimeseries(
      [entry("2026-03-01", 4), entry("2026-01-01", 4), entry("2026-02-01", 4)],
      [],
      "month",
    );
    expect(keys(result)).toEqual(["2026-01", "2026-02", "2026-03"]);
  });
});

// =====================================================================
// 7. Obranné chování a UTC hranice
// =====================================================================
describe("bucketContactTimeseries — obranné chování a UTC", () => {
  test("dateTo < date se bere jako jednodenní záznam (defenzivně)", () => {
    const result = bucketContactTimeseries(
      [entry("2026-03-10", 8, "2026-03-05")],
      [],
      "month",
    );
    const b = byKey(result).get("2026-03");
    expect(b?.days).toBe(1);
    expect(b?.hours).toBe(8);
  });

  test("ISO datetime s pozdním UTC časem bucketuje podle UTC data (březen)", () => {
    // 31. 3. 23:00 UTC — musí zůstat v březnu (žádný posun do dubna).
    const result = bucketContactTimeseries(
      [entry("2026-03-31T23:00:00.000Z", 4)],
      [],
      "month",
    );
    expect(keys(result)).toEqual(["2026-03"]);
  });

  test("ISO datetime platby bucketuje podle UTC data", () => {
    const result = bucketContactTimeseries(
      [],
      [payment("2026-12-31T23:59:59.000Z", 100)],
      "year",
    );
    expect(keys(result)).toEqual(["2026"]);
  });

  test("hodiny s desetinnými místy se sčítají přesně", () => {
    const result = bucketContactTimeseries(
      [entry("2026-03-02", 2.5), entry("2026-03-03", 1.25)],
      [],
      "month",
    );
    expect(byKey(result).get("2026-03")?.hours).toBeCloseTo(3.75, 6);
  });
});
