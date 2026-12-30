# Testovací strategie — Stavba

Tento adresář je centrálním místem testovacích sad aplikace. Strategie je budována postupně —
každá nová funkce dostane sadu před implementací (TDD) a sady zůstávají jako trvalá regresní pojistka.

## Struktura

```
tests/
  unit/           — unit testy čisté logiky (bun:test, bez DB a Reactu)
  integration/    — (budoucnost) API routy s reálnou DB
  e2e/            — (budoucnost) end-to-end scénáře přes Agent Browser / Playwright

docs/TESTS/
  README.md                          — tento soubor (strategie a konvence)
  contact-timeseries-chart.md        — manuální akceptační sada: graf v detailu kontaktu
  (další sady: jedna .md na funkci)
```

## Druhy sad

| Druh | Kdy použít | Nástroj | Umístění |
|---|---|---|---|
| **Unit** | Čistá logika: výpočty, agregace, transformace, validace | `bun:test` (vestavěný runner) | `tests/unit/*.test.ts` |
| **Manuální akceptační** | UI chování, interakce, responsivita, krajinové stavy | procházení dle dokumentu + Agent Browser | `docs/TESTS/<funkce>.md` |
| **Integrační** | API endpointy, DB dotazy, autorizační pravidla | `bun:test` + testovací DB | `tests/integration/` (budoucnost) |
| **E2E** | klíčové uživatelské toky napříč aplikací | Agent Browser / Playwright | `tests/e2e/` (budoucnost) |

## Konvence

### Unit testy
- Soubory `*.test.ts`, spouštění `bun run test` (nebo `bun test tests/unit/<soubor>`).
- Importy přes alias `@/` (Bun respektuje tsconfig paths).
- Jeden `describe` na logickou oblast; názvy testů v češtině, popisující chování (ne „test 1").
- Testy definují kontrakt PŘED implementací — červená fáze je očekávaná, ne chyba.
- Žádné I/O, žádný DB přístup, žádné React — jen čisté funkce a deterministická data.
- Datumové konstanty piš explicitně (ISO stringy), žádné `new Date()` závislosti na dnešku.

### Manuální akceptační sady
- Formát: metadata tabulka nahoře, pravidla funkce, **konkrétní fixture data** (včetně ručně
  vypočtených očekávaných hodnot — věrohodný zdroj pravdy), pak testovací případy v tabulkách.
- ID případů: prefix sekce + pořadí (`A1`, `B3`, `C2`…), odkazy na ID používej v commitech/issue.
- Sloupec „Stav" (☐) se odškrtává při procházení; sada se verzuje („Verze sady") při větších změnách.
- Sekce E (regrese) je povinná — kontrola, že okolní funkce zůstaly nedotčeny.

## Kvalitní brány (quality gates)

### Příkazy

| Příkaz | Co dělá |
|---|---|
| `bun run lint` | ESLint (celý repozitář) |
| `bun run typecheck` | `tsc --noEmit` — plná kontrola typů (PŘÍSNÁ — musí projít s 0 chyb) |
| `bun run typecheck:ratchet` | Historická mezibrána (ratchet) — stále funkční, brána je od Fáze 2 přísná |
| `bun run test` | Unit testy (Bun test runner) |
| `bun run check` | lint + typecheck + testy — aktivní kvalitní brána |

### Pre-commit hook

Hooky jsou verzované v `.githooks/`. Po naklonování repozitáře je aktivuje
`bun install` (postinstall), případně ručně:

```bash
bun run hooks:install   # git config core.hooksPath .githooks
```

Před každým commitem se spustí: **ESLint → TypeScript (přísný) → unit testy**.
CI na GitHubu (`.github/workflows/quality.yml`) spouští totéž na serveru —
ochrana i proti `git commit --no-verify` a rozbitému lokálnímu prostředí.

### TypeScript brána — PŘÍSNÁ (od Fáze 2)

Historický dluh typových chyb (246) byl splacen — baseline dosáhla 0.
Nyní platí **přísné pravidlo: 0 chyb**:

- `next.config.ts` má `typescript.ignoreBuildErrors: false` — typové chyby
  selhávají i build.
- Pre-commit i CI spouští `bun run typecheck` — jakákoli chyba blokuje commit/push.
- Nenávrat k `ignoreBuildErrors: true`. Když se něco rozbije, oprav to.
- Pozn.: lokální `typecheck`/`typecheck:ratchet` samo generuje
  `src/generated/version.ts` (idempotentně) — TS2307 na `@/generated/version`
  tedy nemůže nastat jako falešný alarm.

### Ratchet (historie) — jak se dluh splácel

Mezi Fází 1 a 2 běžel ratchet jako mezibrána **„žádné NOVÉ chyby“**:

- `.typecheck-baseline.json` ukládá počty chyb per soubor + kód chyby.
- Nová chyba → ratchet selže a commit se zablokuje; oprava → auto-shrink.
- Počty per soubor + kód — „někde opravím 10 a jinde přidám 10“ NEprojde.
- Vědomé přijetí výjimky: `bun run typecheck:ratchet --update`.
- Skript `scripts/typecheck-ratchet.ts` a baseline zůstávají v repu jako
  historie; odstranit je lze při příští údržbě.

### Roadmapa k přísné bráně — DOKONČENA

1. ~~**Fáze 1 — quick wins (~72 % dluhu)**~~ **HOTOVO (commit `253a139`):**
   typ `TranslateFn` (−102), `required: false` v project-templates (−74),
   mrtvé Supabase soubory (−3). Baseline: 246 → 67. Bez dopadu na runtime.
2. ~~**Fáze 2 — zbytek (67 chyb) podle rizika**~~ **HOTOVO:**
   - TS2554/TS2339 (skutečné bugy): backfill-converted route, cron platby,
     invite page, authz… (mezikomity).
   - TS2322/TS2345 (nesoulad typů): seed skripty (owner+slug),
     export-templates (`toPdfSectionIds` sanitizace), dashboard enumy
     (`normalizePhase` server-side), payment-dialog (`Number(vatRate)`),
     sortable-budget (defaulty), timeline-tab (odvozený typ dialogu),
     recharts Pie label, Radix tri-state Checkbox, `BudgetItemPatchData`.
   - Ojedinělé: `Prisma` import z @prisma/client, `I18N_KEY_MAP` doplnění,
     locales `Partial<Record>`…
3. ~~**Při baseline = 0**~~ **HOTOVO:** `ignoreBuildErrors: false`,
   pre-commit + CI na přísném `bun run typecheck`.

## Aktuální sady

| Sada | Unit | Manuální | Status |
|---|---|---|---|
| Graf času a financí v detailu kontaktu | `tests/unit/contact-timeseries.test.ts` | `contact-timeseries-chart.md` | implementováno — testy zelené (26/26) |

## Pravidlo pro nové funkce

1. Před implementací: navrhni sadu (unit pro logiku, manuální pro UI) a nechal schválit.
2. Implementuj, dokud nejsou unit testy zelené (`bun run test`).
3. Procházej manuální sadu (případně s Agent Browserem) a odškrtávej.
4. Sada zůstává v repozitáři jako regresní pojistka do budoucna.

## Poznámka k verzování

`tests/` je verzovaná v gitu (dříve byla omylem v .gitignore — opraveno).
Unit testy se spouštějí v pre-commit hooku i v CI, takže regrese se zachytí
před pushnutím i na serveru.
