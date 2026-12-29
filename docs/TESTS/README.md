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
| `bun run typecheck` | `tsc --noEmit` — plná kontrola typů (v současnosti končí chybou kvůli historickému dluhu) |
| `bun run typecheck:ratchet` | Brzda proti novým typovým chybám (viz níže) — zelená, dokud nepřibude NOVÁ chyba |
| `bun run test` | Unit testy (Bun test runner) |
| `bun run check` | lint + typecheck + testy — cílová brána po splacení dluhu |

### Pre-commit hook

Hooky jsou verzované v `.githooks/`. Po naklonování repozitáře je aktivuje
`bun install` (postinstall), případně ručně:

```bash
bun run hooks:install   # git config core.hooksPath .githooks
```

Před každým commitem se spustí: **ESLint → TypeScript ratchet → unit testy**.
CI na GitHubu (`.github/workflows/quality.yml`) spouští totéž na serveru —
ochrana i proti `git commit --no-verify` a rozbitému lokálnímu prostředí.

### Ratchet — brzda proti novým typovým chybám

Projekt má historický dluh typových chyb (`ignoreBuildErrors: true` v
next.config.ts). Až na něj dojde, platí pravidlo **„žádné NOVÉ chyby“**:

- `.typecheck-baseline.json` (verzovaná v repu) ukládá počty chyb per soubor + kód chyby.
- Nová chyba (nový soubor, nebo vyšší počet) → ratchet selže a commit se zablokuje.
- Oprava chyby → baseline se automaticky zmenší (dluh jde jen dolů).
- Počty jsou per soubor + kód, nikoli globální — „někde opravím 10 a jinde přidám 10“ NEprojde bez povšimnutí.
- Vědomé přijetí výjimky: `bun run typecheck:ratchet --update`.

### Roadmapa k přísné bráně

1. ~~**Fáze 1 — quick wins (~72 % dluhu)**~~ **HOTOVO (commit `253a139`):**
   typ `TranslateFn` (−102), `required: false` v project-templates (−74),
   mrtvé Supabase soubory (−3). Baseline: 246 → 67. Bez dopadu na runtime.
2. **Fáze 2 — zbytek (67 chyb) podle rizika:**
   - Nejdřív **TS2554 (10×) + TS2339 (20×)** — podezření na skutečné bugy
     (backfill-converted route, cron opakující se platby, dashboard-tab…).
   - Pak **TS2322 (19×) + TS2345 (7×) + TS18047 (4×)** — nesoulad typů
     (payment-dialog, invite page, timeline-tab, audit.ts `never`…).
   - Zbytek: ojedinělé TS2305/TS2740/TS2739/TS2353/TS2344 + `scripts/`.
3. **Při baseline = 0:** v `next.config.ts` nastavit `typescript.ignoreBuildErrors: false`
   a v `.githooks/pre-commit` vyměnit ratchet za přísný `bun run typecheck`.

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
