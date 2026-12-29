#!/usr/bin/env bun
/**
 * Typecheck ratchet — brzda proti NOVÝM typovým chybám.
 *
 * Kontext: projekt má historický dluh typových chyb (viz
 * `typescript.ignoreBuildErrors: true` v next.config.ts), takže přísná
 * brána `tsc --noEmit` zatím nemůže být tvrdou podmínkou commitu.
 *
 * Princip ratchet (brzdy):
 *  - `.typecheck-baseline.json` (verzovaná v repu) ukládá počty chyb
 *    per soubor + kód chyby (TS2345, TS2741, …).
 *  - Nová chyba (nový soubor, nebo vyšší počet) → SELHÁNÍ (exit 1).
 *  - Oprava chyby → baseline se automaticky zmenší (dluh jde jen dolů).
 *  - Vědomé přijetí výjimky: `bun run typecheck:ratchet --update`.
 *
 * Počet se počítá per soubor + kód, nikoli globálně — takže "někde
 * opravím 10 chyb a jinde přidám 10 nových" NEprojde bez povšimnutí.
 *
 * Cesta k přísné bráně: až baseline klesne na 0, vyměnit ratchet za
 * `bun run typecheck` v .githooks/pre-commit a v next.config.ts nastavit
 * `ignoreBuildErrors: false`. Viz docs/TESTS/README.md.
 */
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import * as path from "node:path";

const BASELINE_FILE = path.join(process.cwd(), ".typecheck-baseline.json");

/** Mapa: soubor → (kód chyby → počet výskytů) */
type Baseline = Record<string, Record<string, number>>;

const forceUpdate = process.argv.slice(2).includes("--update");

function fail(message: string): never {
  console.error(message);
  process.exit(1);
}

/** Spustí tsc a vrátí syrový výstup + exit kód. */
function runTsc(): { output: string; status: number | null } {
  const result = spawnSync("bunx", ["tsc", "--noEmit"], {
    encoding: "utf8",
    cwd: process.cwd(),
  });
  if (result.error) {
    fail(`typecheck-ratchet: nepodařilo se spustit tsc (${result.error.message}).`);
  }
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`.replace(
    /\u001b\[[0-9;]*m/g,
    "",
  );
  return { output, status: result.status };
}

/** Rozparsuje řádky ve tvaru `soubor(řádek,sloupec): error TSxxxx: …`. */
function parseErrors(output: string): Baseline {
  const errors: Baseline = {};
  for (const line of output.split("\n")) {
    const match = /^([^(]+)\(\d+,\d+\): error (TS\d+):/.exec(line);
    if (match) {
      const file = match[1];
      const code = match[2];
      errors[file] = errors[file] ?? {};
      errors[file][code] = (errors[file][code] ?? 0) + 1;
    }
  }
  return errors;
}

function totalErrors(baseline: Baseline): number {
  return Object.values(baseline)
    .flatMap((codes) => Object.values(codes))
    .reduce((sum, n) => sum + n, 0);
}

function loadBaseline(): Baseline | null {
  if (!existsSync(BASELINE_FILE)) return null;
  try {
    return JSON.parse(readFileSync(BASELINE_FILE, "utf8")) as Baseline;
  } catch {
    return fail(
      `typecheck-ratchet: ${path.basename(BASELINE_FILE)} není validní JSON. ` +
        `Oprav ručně, nebo jej smaž a znovu inicializuj.`,
    );
  }
}

/** Uloží baseline deterministicky (setříděné klíče → čitelné diffy). */
function saveBaseline(baseline: Baseline): void {
  const sorted: Baseline = {};
  for (const file of Object.keys(baseline).sort()) {
    sorted[file] = {};
    for (const code of Object.keys(baseline[file]).sort()) {
      sorted[file][code] = baseline[file][code];
    }
  }
  writeFileSync(BASELINE_FILE, `${JSON.stringify(sorted, null, 2)}\n`);
}

// ---------------------------------------------------------------------
// Hlavní tok
// ---------------------------------------------------------------------

const { output, status } = runTsc();
const current = parseErrors(output);
const currentTotal = totalErrors(current);

// tce skončilo non-zero, ale bez rozpoznaných typových chyb → pravděpodobně
// rozbitá konfigurace nebo chyba prostředí. To není "čistý stav" — selhat.
if (status !== 0 && currentTotal === 0 && output.trim().length > 0) {
  fail(
    `typecheck-ratchet: tsc selhal bez rozpoznaných typových chyb ` +
      `(konfigurace?). Výstup:\n${output}`,
  );
}

const baseline = loadBaseline();

if (baseline === null) {
  saveBaseline(current);
  console.warn(
    `typecheck-ratchet: baseline inicializována na ${currentTotal} chyb. ` +
      `Commitni ji spolu s kódem.`,
  );
  process.exit(0);
}

const baselineTotal = totalErrors(baseline);

// Regrese = jakékoli (soubor, kód), kde aktuální počet > baseline.
const regressions: string[] = [];
for (const file of Object.keys(current)) {
  for (const code of Object.keys(current[file])) {
    const now = current[file][code];
    const before = baseline[file]?.[code] ?? 0;
    if (now > before) {
      regressions.push(`  ${file}  ${code}: ${before} → ${now}`);
    }
  }
}

if (regressions.length > 0 && !forceUpdate) {
  console.error(
    `typecheck-ratchet: SELHÁNÍ — nové typové chyby (${regressions.length}×):`,
  );
  for (const line of regressions.slice(0, 20)) console.error(line);
  if (regressions.length > 20) {
    console.error(`  … a dalších ${regressions.length - 20}`);
  }
  console.error("");
  console.error("Detaily všech chyb: bun run typecheck");
  console.error(
    "Je-li zvýšení záměrné a zdůvodněné, přijmi jej: bun run typecheck:ratchet --update",
  );
  process.exit(1);
}

// Prošlo (bez regrese, nebo vědomě přijaté) — synchronizujeme baseline
// s aktuálním stavem (auto-shrink při opravách).
if (currentTotal !== baselineTotal || forceUpdate) {
  saveBaseline(current);
  const arrow = currentTotal < baselineTotal ? "↓" : "↑";
  console.log(
    `typecheck-ratchet: baseline aktualizována ${baselineTotal} → ${currentTotal} ${arrow}`,
  );
} else {
  console.log(`typecheck-ratchet: OK (${currentTotal} chyb, beze změny).`);
}

if (currentTotal === 0) {
  console.log(
    "typecheck-ratchet: NULA chyb! Je čas přepnout na přísnou bránu — viz docs/TESTS/README.md.",
  );
}
process.exit(0);
