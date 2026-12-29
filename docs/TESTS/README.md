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

## aktuální sady

| Sada | Unit | Manuální | Status |
|---|---|---|---|
| Graf času a financí v detailu kontaktu | `tests/unit/contact-timeseries.test.ts` | `contact-timeseries-chart.md` | testy připraveny, čeká na implementaci |

## Pravidlo pro nové funkce

1. Před implementací: navrhni sadu (unit pro logiku, manuální pro UI) a nechal schválit.
2. Implementuj, dokud nejsou unit testy zelené (`bun run test`).
3. Procházej manuální sadu (případně s Agent Browserem) a odškrtávej.
4. Sada zůstává v repozitáři jako regresní pojistka do budoucna.
