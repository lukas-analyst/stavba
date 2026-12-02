# Analýza — Projektové přílohy (Project Attachments)

> **Datum:** 27. listopadu 2026
> **Status:** Návrh k diskuzi
> **Verze:** 1.0.0-beta

---

## 1. Požadavky

Uživatel potřebuje přidat ke každému projektu **více příloh** — plánovací dokumenty, rozvržení, schémata:

| Příklad | Kategorie |
|---------|-----------|
| Rozvržení kuchyně | `kitchen_layout` |
| Rozvržení koupelny | `bathroom_layout` |
| Elektrické rozvody | `electrical_layout` |
| Odpadní rozvody | `plumbing_waste` |
| Vodovodní rozvody | `plumbing_water` |
| Datové rozvody | `data_layout` |
| Vytápění | `heating_layout` |
| Jiné | `other` |

### Funkční požadavky:
1. **Více příloh per projekt** — neomezeně (typicky 5-15)
2. **Kategorie** — předdefinované (přeložitelné), + `other` pro vlastní
3. **Vlastní název** — uživatel si pojmenuje každou přílohu
4. **Verzování** — editor+ může aktualizovat URL → stará verze se zachová
5. **Odkaz** — každá příloha má URL (stejně jako studyUrl/documentationUrl)
6. **Zobrazení** — v Dashboard (Přehled) + Správa projektu
7. **Konzistence** — MD3 design, i18n (7 jazyků), typografie, architektura

---

## 2. Současný stav

### DB model (Project):
```prisma
studyUrl         String?   // 1 URL — architektonická studie
documentationUrl String?   // 1 URL — projektová dokumentace
mapUrl           String?   // 1 URL — odkaz na mapu
```

**Omezení:** Pouze 3 pevné URL pole — nelze přidat další kategorie.

### Existující pattern (BudgetItemLink):
```prisma
model BudgetItemLink {
  id           String     @id @default(cuid())
  budgetItemId String
  label        String     // uživatelský název
  url          String     // URL
  sortOrder    Int        @default(0)
  createdAt    DateTime   @default(now())
  updatedAt    DateTime   @updatedAt
  @@index([budgetItemId])
}
```

**Výhoda:** Tento pattern už aplikace zná — UI, API, i editace v dialogu.

### UI komponenty:
- `ExternalLinkButton` — ikona + label, 4 typy (study, documentation, map, custom)
- `property-metadata-card` — editace + read-only zobrazení odkazů
- Dashboard — pill tlačítka pro studyUrl/documentationUrl

---

## 3. Návrh DB modelu

### Nové modely:

```prisma
/// Kategorie projektových příloh — předdefinované + "other"
/// Kategorie jsou přeložitelné (i18n klíče), ne ukládají se do DB.
/// V DB se ukládá pouze category ID (string), překlad se děje v UI.

model ProjectAttachment {
  id          String   @id @default(cuid())
  /// FK to Project
  projectId   String
  project     Project  @relation(fields: [projectId], references: [id], onDelete: Cascade)
  
  /// Kategorie přílohy — předdefinovaný ID:
  /// "kitchen_layout", "bathroom_layout", "electrical_layout",
  /// "plumbing_waste", "plumbing_water", "data_layout",
  /// "heating_layout", "other"
  /// UI překládá přes i18n klíč `attachments.categories.<id>`
  category    String   @default("other")
  
  /// Uživatelský název (např. "Rozvržení kuchyně — verze 2")
  /// Povinné — UI vždy zobrazí label místo raw URL
  label       String
  
  /// Aktuální URL (nejnovější verze)
  url         String
  
  /// Verze přílohy (inkrementální — 1, 2, 3, ...)
  /// Zvyšuje se při každé aktualizaci URL
  version     Int      @default(1)
  
  /// FK to User — kdo vytvořil/aktualizoval (pro audit)
  createdBy   String?
  createdUser User?    @relation(fields: [createdBy], references: [id], onDelete: SetNull)
  
  /// Manual sort order (pro drag-and-drop reordering v UI)
  sortOrder   Int      @default(0)
  
  createdAt   DateTime @default(now())
  updatedAt   DateTime @updatedAt
  
  /// Verze historie (1:N — každá příloha má N verzí)
  versions    ProjectAttachmentVersion[]
  
  @@index([projectId])
  @@index([projectId, category])
  @@index([sortOrder])
}

/// Historie verzí přílohy — každá aktualizace URL vytvoří nový záznam
model ProjectAttachmentVersion {
  id           String   @id @default(cuid())
  /// FK to ProjectAttachment
  attachmentId String
  attachment   ProjectAttachment @relation(fields: [attachmentId], references: [id], onDelete: Cascade)
  
  /// Číslo verze (1, 2, 3, ...)
  version      Int
  
  /// URL v této verzi
  url          String
  
  /// FK to User — kdo vytvořil tuto verzi
  createdBy    String?
  createdUser  User?    @relation(fields: [createdBy], references: [id], onDelete: SetNull)
  
  /// Kdy byla tato verze vytvořena
  createdAt    DateTime @default(now())
  
  @@index([attachmentId])
  @@index([version])
}
```

### Vztah k existujícím polím:
- `studyUrl`, `documentationUrl`, `mapUrl` **zůstávají** v Project modelu (backward compatibility)
- Nové přílohy jsou **doplňkové** — uživatel může mít jak stará pole, tak nové přílohy
- Případná migrace: skript který převede `studyUrl` → `ProjectAttachment(category: "study")` atd.

### Dopad na Project model:
```prisma
model Project {
  // ... existující pole ...
  attachments ProjectAttachment[]
}
```

---

## 4. Návrh API routes

### Nové routes (4):

| Metoda | Path | Auth | Popis |
|--------|------|------|-------|
| `GET` | `/api/projects/[id]/attachments` | viewer | Seznam příloh |
| `POST` | `/api/projects/[id]/attachments` | editor | Vytvořit přílohu |
| `PATCH` | `/api/attachments/[id]` | editor | Aktualizovat (label, category, URL → nová verze) |
| `DELETE` | `/api/attachments/[id]` | editor | Smazat přílohu (+ kaskádově verze) |

### `GET /api/projects/[id]/attachments`
```json
[
  {
    "id": "cly123...",
    "category": "kitchen_layout",
    "label": "Rozvržení kuchyně — verze 2",
    "url": "https://drive.google.com/...",
    "version": 2,
    "sortOrder": 0,
    "createdBy": "cly987...",
    "createdAt": "2026-11-01T10:00:00.000Z",
    "updatedAt": "2026-11-15T14:00:00.000Z",
    "versions": [
      {
        "id": "cly456...",
        "version": 1,
        "url": "https://drive.google.com/old-version",
        "createdAt": "2026-11-01T10:00:00.000Z"
      },
      {
        "id": "cly789...",
        "version": 2,
        "url": "https://drive.google.com/...",
        "createdAt": "2026-11-15T14:00:00.000Z"
      }
    ]
  }
]
```

### `POST /api/projects/[id]/attachments`
**Body:**
```json
{
  "category": "kitchen_layout",
  "label": "Rozvržení kuchyně",
  "url": "https://drive.google.com/..."
}
```
**Response 201:** Vytvořená příloha (včetně `version: 1` a `versions: [{ version: 1, ... }]`)

### `PATCH /api/attachments/[id]`
**Body (všechna pole volitelná):**
```json
{
  "label": "Rozvržení kuchyně — finální",
  "category": "kitchen_layout",
  "url": "https://drive.google.com/new-version"
}
```
**Logika:**
- Změna `url` → vytvoří novou `ProjectAttachmentVersion`, `version++`
- Změna `label`/`category` → updatuje přímo (bez nové verze)
- Vrací aktualizovanou přílohu s verzemi

### `DELETE /api/attachments/[id]`
Smaže přílohu + kaskádově všechny verze.

---

## 5. Návrh UI komponent

### 5a. Rozšíření `ExternalLinkButton`

Přidat ikony pro nové kategorie:

```typescript
type LinkType = 
  | "study" | "documentation" | "map" | "custom"
  // Nové kategorie příloh:
  | "kitchen_layout" | "bathroom_layout" | "electrical_layout"
  | "plumbing_waste" | "plumbing_water" | "data_layout"
  | "heating_layout" | "other";

const ICON_MAP: Record<LinkType, typeof ExternalLinkIcon> = {
  study: Compass,
  documentation: FileText,
  map: MapPin,
  kitchen_layout: UtensilsCrossed,       // kuchyně
  bathroom_layout: Bath,                 // koupelna
  electrical_layout: Zap,                // elektrika
  plumbing_waste: Pipette,               // odpad
  plumbing_water: Droplets,              // voda
  data_layout: Network,                  // data
  heating_layout: Thermometer,           // vytápění
  other: Paperclip,                      // ostatní
  custom: ExternalLinkIcon,
};
```

### 5b. Nový komponent: `AttachmentList`

Zobrazí seznam příloh v `property-metadata-card` (Správa projektu):

```
┌─────────────────────────────────────────────┐
│ 📎 Projektové přílohy                  [+] │
├─────────────────────────────────────────────┤
│ 🍳 Rozvržení kuchyně          v2  [edit] │
│ 🛁 Rozvržení koupelny         v1  [edit] │
│ ⚡ Elektrické rozvody         v3  [edit] │
│ 📄 Jiné — Statický posudek   v1  [edit] │
└─────────────────────────────────────────────┘
```

- Každá příloha: ikona (podle kategorie) + label + verze + edit tlačítko
- Klik na přílohu → otevře URL v novém tabu
- Edit → dialog (label, category, URL)
- `+` → nová příloha dialog
- Drag-and-drop reordering (sortOrder) — pomocí @dnd-kit (již v projektu)

### 5c. Nový komponent: `AttachmentDialog`

Dialog pro vytvoření/úpravu přílohy:

```
┌──────────────────────────────────────────┐
│ Nová příloha                         [×] │
├──────────────────────────────────────────┤
│ Kategorie:  [Rozvržení kuchyně      ▼]  │
│ Název:      [Rozvržení kuchyně v2    ]  │
│ URL:        [https://drive.google... ] 🔗│
│                                          │
│ ── Historie verzí ──                     │
│ v2  2026-11-15  Lukáš H.  [aktuální]    │
│ v1  2026-11-01  Lukáš H.  [obnovit]     │
├──────────────────────────────────────────┤
│                    [Zrušit]  [Uložit]    │
└──────────────────────────────────────────┘
```

- Kategorie: `Select` s předdefinovanými hodnotami (i18n)
- Název: `Input` (povinný)
- URL: `Input` type=url (povinný, s validací)
- Historie verzí: seznam s možností „obnovit" (rollback na starší verzi)
- Používá `AddDialogShell` (existující pattern z budget/payment/time dialogů)

### 5d. Dashboard (Přehled)

Přílohy se zobrazí jako pill tlačítka (stejně jako studyUrl/documentationUrl):

```
[🧭 Architektonická studie] [📄 Projektová dokumentace] [🍳 Rozvržení kuchyně] [⚡ Elektrické rozvody]
```

- Používá `ExternalLinkButton` s `size="xs"`
- Ikona podle kategorie
- Label = uživatelský název přílohy

---

## 6. Návrh i18n klíčů

### `common.attachments` namespace:

```json
{
  "common": {
    "attachments": {
      "title": "Projektové přílohy",
      "add": "Přidat přílohu",
      "edit": "Upravit přílohu",
      "delete": "Smazat přílohu",
      "version": "verze",
      "current": "aktuální",
      "restore": "Obnovit",
      "noAttachments": "Zatím nebyly přidány žádné přílohy.",
      "categories": {
        "kitchen_layout": "Rozvržení kuchyně",
        "bathroom_layout": "Rozvržení koupelny",
        "electrical_layout": "Elektrické rozvody",
        "plumbing_waste": "Odpadní rozvody",
        "plumbing_water": "Vodovodní rozvody",
        "data_layout": "Datové rozvody",
        "heating_layout": "Vytápění",
        "other": "Jiné"
      },
      "label": {
        "category": "Kategorie",
        "name": "Název",
        "url": "URL odkaz"
      },
      "placeholder": {
        "name": "např. Rozvržení kuchyně — verze 2",
        "url": "https://drive.google.com/..."
      },
      "toasts": {
        "createSuccess": "Příloha byla přidána.",
        "updateSuccess": "Příloha byla aktualizována.",
        "deleteSuccess": "Příloha byla smazána.",
        "createError": "Přílohu se nepodařilo přidat. Zkuste to prosím znovu.",
        "updateError": "Přílohu se nepodařilo aktualizovat. Zkuste to prosím znovu.",
        "deleteError": "Přílohu se nepodařilo smazat. Zkuste to prosím znovu."
      }
    }
  }
}
```

### 7 jazyků:
| cs | en | pl | vi | hu | es | it |
|----|----|----|----|----|----|-----|
| ✅ | ✅ | ✅ | ✅ | ✅ | ✅ | ✅ |

---

## 7. Verzování — detail

### Kdy se vytvoří nová verze?
- **Ano** — uživatel změní URL v edit dialogu
- **Ne** — uživatel změní pouze label nebo kategorii

### Struktura verze:
```
ProjectAttachmentVersion {
  id: "cly...",
  attachmentId: "cly...",
  version: 2,
  url: "https://drive.google.com/new-url",
  createdBy: "cly987...",
  createdAt: "2026-11-15T14:00:00.000Z"
}
```

### „Obnovit" starší verzi:
- Klik na „Obnovit" u starší verze
- Vytvoří se NOVÁ verze (version++) s URL ze staré verze
- Stará verze zůstává v historii (žádné mazání)
- API: `PATCH /api/attachments/[id]` s `url` ze staré verze

---

## 8. Audit log

Každá akce (create, update, delete) se loguje přes `logChanges()`:

```typescript
await logChanges(
  projectId,
  "ProjectAttachment",
  attachment.id,
  "create",
  null,
  { category, label, url, version: 1 },
);
```

Zobrazeno v audit logu (Management tab) stejně jako ostatní entity.

---

## 9. Bezpečnost

| Aspekt | Řešení |
|--------|--------|
| **Auth** | `requireProjectAccess(id, "viewer")` pro GET, `"editor"` pro POST/PATCH/DELETE |
| **URL validace** | `isValidUrl()` na frontendu + Zod `z.string().url()` na API |
| **XSS** | URL se renderuje jako `href` v `<a target="_blank" rel="noopener noreferrer">` — stejně jako existující odkazy |
| **SQL injection** | Prisma parameterized (žádné raw queries) |
| **Rate limiting** | Není potřeba (přílohy se editují zřídka) |

---

## 10. Vliv na performance

| Aspekt | Dopad |
|--------|-------|
| **GET /api/projects/[id]** | Žádný — přílohy se nenačítají v projektu select |
| **GET /api/projects/[id]/attachments** | Nový endpoint — 1 DB dotaz pro přílohy + 1 pro verze (include) |
| **Dashboard** | Přílohy se načítají v `useDashboard`? **Ne** — samostatný `useProjectAttachments` hook |
| **Cache** | `["attachments", projectId]` query key, `staleTime: 60s` |

---

## 11. Migrace

### DB migrace:
```sql
-- 1. Vytvořit tabulky
CREATE TABLE "project_attachments" (
  "id" TEXT PRIMARY KEY,
  "projectId" TEXT NOT NULL REFERENCES "projects"("id") ON DELETE CASCADE,
  "category" TEXT NOT NULL DEFAULT 'other',
  "label" TEXT NOT NULL,
  "url" TEXT NOT NULL,
  "version" INTEGER NOT NULL DEFAULT 1,
  "createdBy" TEXT REFERENCES "User"("id") ON DELETE SET NULL,
  "sortOrder" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL
);

CREATE TABLE "project_attachment_versions" (
  "id" TEXT PRIMARY KEY,
  "attachmentId" TEXT NOT NULL REFERENCES "project_attachments"("id") ON DELETE CASCADE,
  "version" INTEGER NOT NULL,
  "url" TEXT NOT NULL,
  "createdBy" TEXT REFERENCES "User"("id") ON DELETE SET NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. Indexy
CREATE INDEX "project_attachments_projectId_idx" ON "project_attachments"("projectId");
CREATE INDEX "project_attachments_projectId_category_idx" ON "project_attachments"("projectId", "category");
CREATE INDEX "project_attachments_sortOrder_idx" ON "project_attachments"("sortOrder");
CREATE INDEX "project_attachment_versions_attachmentId_idx" ON "project_attachment_versions"("attachmentId");

-- 3. Volitelná migrace existujících URL do příloh
INSERT INTO "project_attachments" ("id", "projectId", "category", "label", "url", "version", "sortOrder", "createdAt", "updatedAt")
SELECT gen_random_uuid(), "id", 'study', 'Architektonická studie', "studyUrl", 1, 0, NOW(), NOW()
FROM "projects" WHERE "studyUrl" IS NOT NULL;
```

Nebo `bunx prisma db push` (synchronizuje celé schema).

---

## 12. Odhad práce

| Fáze | Úkol | Čas |
|------|------|-----|
| **1** | DB model + migrace (Prisma schema) | 30 min |
| **2** | API routes (4 routes + Zod schemas) | 1h |
| **3** | i18n klíče (7 lokalit × ~20 klíčů) | 30 min |
| **4** | `ExternalLinkButton` rozšíření (ikony) | 20 min |
| **5** | `AttachmentList` komponent (Správa projektu) | 1h |
| **6** | `AttachmentDialog` komponent (create/edit) | 1.5h |
| **7** | Dashboard integrace (pill tlačítka) | 30 min |
| **8** | Audit log + test + dokumentace | 30 min |
| **Celkem** | | **~5.5h** |

---

## 13. Konzistence s existujícími standardy

| Standard | Jak je dodržen |
|----------|----------------|
| **MD3 design** | `ExternalLinkButton` (pill tlačítka), `AddDialogShell` (dialog), `type-label`/`type-body` (typografie) |
| **i18n** | 7 lokalit, `common.attachments.*` namespace, kategorie přeložitelné |
| **Typografie** | `type-label`, `type-body`, `type-label-sm` — žádné raw `text-*` |
| **Barvy** | MD3 tokeny (`bg-surface-container-low`, `border-outline-variant`, `text-on-surface-variant`) |
| **Architektura** | API routes v `src/app/api/`, hooks v `src/lib/api.ts`, komponenty v `src/components/` |
| **Auth** | `requireProjectAccess(id, "viewer"/"editor")` — stejně jako budget/payments |
| **Audit log** | `logChanges()` — stejně jako všechny entity |
| **Caching** | TanStack Query `["attachments", projectId]`, `staleTime: 60s` |
| **Zod validace** | `parseBody()` + `parseParam()` — stejně jako všechny API routes |
| **Error handling** | `try/catch` + `console.error` + lokalizované error zprávy |
| **Knihovny** | @dnd-kit (reorder), shadcn/ui (Select, Input, Dialog), lucide-react (ikony) |

---

## 14. Otevřené otázky

### Q1: Migrace starých URL do příloh?
- **a)** Ano — `studyUrl`/`documentationUrl` se převedou na `ProjectAttachment` a původní pole se odstraní
- **b)** Ne — původní pole zůstanou, přílohy jsou doplňkové
- **Doporučuji b)** — méně rizikové, backward compatible

### Q2: Upload souborů vs. jen URL?
- Tato analýza předpokládá **pouze URL odkazy** (Google Drive, Dropbox, atd.)
- Upload souborů by vyžadoval: Vercel Blob / S3 storage, file size limits, MIME type validation
- **Doporučuji zatím jen URL** — jednodušší, konzistentní se studyUrl/documentationUrl

### Q3: Kdo vidí historii verzí?
- **a)** Pouze editor+ (v edit dialogu)
- **b)** I viewer (v read-only zobrazení)
- **Doporučuji a)** — viewer vidí jen aktuální verzi

### Q4: Maximální počet příloh?
- Žádný limit (typicky 5-15 per projekt)
- Případný limit: 50 (jako BudgetItemLink max 100)

### Q5: Kategorie — lze přidat vlastní?
- Ne — kategorie jsou pevně dané (8 předdefinovaných + `other`)
- Pokud uživatel potřebuje vlastní, použije `other` s vlastním názvem
