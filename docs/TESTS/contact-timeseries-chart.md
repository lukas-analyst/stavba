# Testovací sada: Graf času a financí v detailu kontaktu

| | |
|---|---|
| **Funkce** | Dynamický graf s posuvníkem času (Brush) v detailu kontaktu — náhrada statických dlaždic „Souhrn času a financí" |
| **Verze sady** | 1.0 |
| **Datum vytvoření** | 2026-12-17 |
| **Související unit testy** | `tests/unit/contact-timeseries.test.ts` (bucketovací logika) |
| **Status implementace** | ⏳ čeká na implementaci |

## Pravidla funkce (uzavřený kontrakt)

1. **Hodiny** — součet `hours` (hodiny na osobu), `workerCount` se ignoruje.
2. **Dny** — součet rozsahů položek (překryvy se počítají samostatně).
3. **Vícedenní položka přes hranici měsíce** — poměrné dělení hodin i dnů podle počtu dnů v každém měsíci.
4. **Zaplaceno** — součet `amountConverted` (projektová měna).
5. **Prázdné měsíce** — nuly (spojitá osa od první do poslední aktivity, bez děr, bez tažení k dnešku).
6. **Výchozí stav** — jednotka: hodiny; granularity: měsíce; Brush: celý rozsah.

## Testovací fixture

V testovacím projektu vytvoř kontakt **„Stavební test s.r.o."** a přidej mu následující data.
Zvol data v relativní minulosti, aby bylo zřejmé, že osa se netáhne k dnešku.

### Časové záznamy (přiřazené kontaktu)

| # | Datum od | Datum do | Hodiny | Poznámka |
|---|---|---|---|---|
| T1 | 10. 2. 2026 | — | 8 | jednodenní |
| T2 | 25. 2. 2026 | 5. 3. 2026 | 90 | přes hranici měsíce (klíčový scénář) |
| T3 | 14. 3. 2026 | — | 4 | jednodenní |

### Platby (přiřazené kontaktu)

| # | Datum | Částka | Poznámka |
|---|---|---|---|
| P1 | 5. 3. 2026 | 12 500 Kč | |
| P2 | 20. 3. 2026 | 7 500 Kč | |

### Očekávané hodnoty grafu (vypočteno ručně — věrohodný zdroj pravdy)

**Měsíční granularity (výchozí):**

| Bucket | Hodiny | Dny | Zaplaceno |
|---|---|---|---|
| 2026-02 | 48 (8 + 40) | 5 (1 + 4) | 0 |
| 2026-03 | 54 (50 + 4) | 6 (5 + 1) | 20 000 |

*Derivace T2 (25. 2.–5. 3., 90 h): únor 4 dny → 40 h, březen 5 dní → 50 h.*

**Denní granularity:** osa 10. 2.–14. 3. (33 bucketů):
- 10. 2.: 8 h / 1 den; 11.–24. 2.: nuly
- 25.–28. 2. a 1.–5. 3.: po 10 h / 1 den
- 6.–13. 3.: nuly; 14. 3.: 4 h / 1 den; 5. 3. navíc 12 500 Kč; 20. 3. mimo osu? — **ne**: platba P2 (20. 3.) prodlužuje osu na 10. 2.–20. 3. (39 bucketů), 15.–19. 3. nuly, 20. 3. 7 500 Kč.

**Roční granularity:** jediný bucket 2026: 102 h / 11 dnů / 20 000 Kč.

### Prázdný kontakt

Vytvoř kontakt **„Prázdný kontakt"** bez jediného záznamu a platby.

---

## A. API endpoint

Endpoint: `GET /api/projects/{projectId}/contacts/{contactId}/timeseries`

| ID | Název | Kroky | Očekávaný výsledek | Stav |
|---|---|---|---|---|
| A1 | Autentizace | Volání bez přihlášení (curl bez cookies) | 401 | ☐ |
| A2 | Viewer přístup | Přihlášený uživatel s rolí viewer | 200 + JSON | ☐ |
| A3 | Cizí kontakt | contactId z jiného projektu | 404 (žádný únik dat mezi projekty) | ☐ |
| A4 | Neexistující kontakt | náhodné cuid | 404 | ☐ |
| A5 | Tvar odpovědi | úspěšné volání nad fixture | `{ entries: [{date, dateTo, hours}], payments: [{date, amountConverted}] }` — žádné další pole (minimální payload) | ☐ |
| A6 | Úplnost dat | srovnání s fixture | 3 záznamy, 2 platby, hodiny/částky odpovídají tabulkám výše | ☐ |

## B. Renderování a data

| ID | Název | Kroky | Očekávaný výsledek | Stav |
|---|---|---|---|---|
| B1 | Dlaždice nahrazeny | otevři detail kontaktu „Stavební test s.r.o." | sekce „Souhrn času a financí" obsahuje graf (ne 4 statické dlaždice) | ☐ |
| B2 | Výchozí stav | otevři detail | granularity = měsíce, jednotka = hodiny, Brush přes celý rozsah | ☐ |
| B3 | Hodnoty měsíčně | porovnej s tabulkou „Měsíční granularity" | únor 48 h / 5 dnů / 0 Kč; březen 54 h / 6 dnů / 20 000 Kč | ☐ |
| B4 | Nulový měsíc | kontakt s aktivitou v lednu a březnu (dočasná data) | únor zobrazený s nulami, žádná díra v čáře | ☐ |
| B5 | Formát měny | pravá osa a tooltip | částky formátované v projektové měně (např. „20 000 Kč", kompaktní „20k" na ose) | ☐ |
| B6 | Osy popsané | vizuální kontrola | levá osa = čas (fialová), pravá osa = zaplaceno (amber), osa X = datum | ☐ |
| B7 | Tooltip | najdi myší na sloupec/čárový bod | tooltip ukazuje období + hodnoty (čas i zaplaceno) | ☐ |

## C. Interakce

| ID | Název | Kroky | Očekávaný výsledek | Stav |
|---|---|---|---|---|
| C1 | Přepínač hodiny/dny | přepni na „Dny" | levá osa a série přepnou na dny (únor 5, březen 6); hodiny zmizí | ☐ |
| C2 | Granularity den | přepni na „Dny" (osa X) | 39 bucketů dle odvození výše; hodnoty odpovídají | ☐ |
| C3 | Granularity rok | přepni na „Roky" | jediný sloupec 2026: 102 h / 11 dnů / 20 000 Kč | ☐ |
| C4 | Brush — zúžení | táhni úchyty Brush na okno únor–březen 2026 | graf přiblíží na zvolené okno; osa X přepočítána | ☐ |
| C5 | Brush — posun | táhni střed Brush okna | okno se posouvá, graf sleduje | ☐ |
| C6 | Brush reset | po zúžení přepni granularity | Brush se vrátí na celý rozsah (žádný rozbitý stav) | ☐ |
| C7 | Rychlost přepínání | přepínej granularity opakovaně | okamžitá odezva (bucketing na klientovi, bez refetche) | ☐ |

## D. Krajinové případy

| ID | Název | Kroky | Očekávaný výsledek | Stav |
|---|---|---|---|---|
| D1 | Prázdný kontakt | otevři detail „Prázdný kontakt" | prázdný stav s hláškou místo prázdného grafu | ☐ |
| D2 | Jen platby | kontakt pouze s platbou | graf s nulovou časovou řadou a viditelnou platební | ☐ |
| D3 | Guest mode | otevři detail jako host | graf se zobrazí (read-only), žádné rozdíly v datech | ☐ |
| D4 | Mobil | zúž viewport na ~375 px | graf čitelný, Brush použitelný (jinak hlásit k předělání) | ☐ |
| D5 | Dlouhá denní osa | kontakt s aktivitou přes 2 roky, granularity den | graf plynulý, osa X ne přetečená štítky | ☐ |

## E. Regrese

| ID | Název | Kroky | Očekávaný výsledek | Stav |
|---|---|---|---|---|
| E1 | Statistiky v seznamu kontaktů | zkontroluj řádky seznamu kontaktů | souhrnné staty (totalPaid, totalHours) nezměněny | ☐ |
| E2 | Ostatní sekce detailu | projdi celý detail kontaktu | kontaktní osoby, poznámky, hodnocení — vše nedotčeno | ☐ |
| E3 | Jiné záložky | záložka Čas, záložka Platby | žádné vedlejší efekty | ☐ |

## Postup spuštění

1. Unit testy: `bun run test` (musí být zelené před ruční akceptací).
2. Manuální sady A–E: projdi po řadě, odškrtávej „Stav".
3. Nové regresní případy doplňuj do této sady (verzuj bumpem „Verze sady").
