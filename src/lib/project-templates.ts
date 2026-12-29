// Project templates with pre-filled budget items for different construction types.
// Each template provides a starting set of budget categories/items that users can customize.

export type ProjectTemplate = {
  type: string;
  label: string;
  description: string;
  // For reconstruction: ask the user about the scope first
  askScope?: boolean;
  scopeOptions?: { id: string; label: string; description: string }[];
  items: TemplateItem[];
};

export type TemplateItem = {
  category: string;
  subcategory: string;
  element?: string;
  phase: string;
  required: boolean;
  note?: string;
  planCost?: number;
  flexibilityPercent?: number;
  planDays?: number;
};

// Common phases — use stable English IDs (Phase B migration).
// These map to PHASE_LEGACY_TO_ID / PHASE_ID_TO_LEGACY in format.ts.
const PRIPRAVA = "preparation";
const DEMOLICE = "demolition";
const HRUBA_STAVBA = "shell";
const ZABYDLOVANI = "finishing";
const DO_BUDOUCNA = "future";

export const PROJECT_TEMPLATES: ProjectTemplate[] = [
  {
    type: "reconstruction",
    label: "Rekonstrukce",
    description: "Rekonstrukce existujícího domu, bytu nebo chalupy.",
    askScope: true,
    scopeOptions: [
      {
        id: "partial",
        label: "Částečná rekonstrukce",
        description: "Jen vybrané místnosti nebo systémy (např. koupelna, kuchyň, elektro)",
      },
      {
        id: "complete",
        label: "Kompletní rekonstrukce",
        description: "Celý objekt včetně hrubé stavby, instalací a dokončovacích prací",
      },
      {
        id: "structural",
        label: "Strukturní rekonstrukce",
        description: "Zásahy do nosných konstrukcí, přestavby, nástavby",
      },
    ],
    items: [
      // Příprava
      { category: "Projekt a příprava", subcategory: "Architekt - Studie", phase: PRIPRAVA, required: true, planCost: 50000, flexibilityPercent: 20, planDays: 30, note: "Architektonická studie rekonstrukce" },
      { category: "Projekt a příprava", subcategory: "Architekt - Projekt", phase: PRIPRAVA, required: true, planCost: 100000, flexibilityPercent: 20, planDays: 45, note: "Projektová dokumentace pro stavební povolení" },
      { category: "Projekt a příprava", subcategory: "Statický posudek", phase: PRIPRAVA, required: false, planCost: 25000, flexibilityPercent: 50, planDays: 14, note: "Pokud se zasahuje do nosných konstrukcí" },
      { category: "Projekt a příprava", subcategory: "Povolení na stavební úřad", phase: PRIPRAVA, required: false, planCost: 20000, flexibilityPercent: 10, planDays: 60, note: "Ohlášení stavebního úřadu nebo stavební povolení" },
      { category: "Projekt a příprava", subcategory: "Průzkum sítí", phase: PRIPRAVA, required: false, planCost: 15000, flexibilityPercent: 30, planDays: 7, note: "Průzkum stávajících inženýrských sítí" },

      // Demolice
      { category: "Demolice", subcategory: "Demoliční práce", phase: DEMOLICE, required: true, planCost: 80000, flexibilityPercent: 50, planDays: 14, note: "Odstranění stávajících konstrukcí, podlah, omítek" },
      { category: "Demolice", subcategory: "Kontejnery a odvoz", phase: DEMOLICE, required: true, planCost: 30000, flexibilityPercent: 30, planDays: 7, note: "Odvoz suti a stavebního odpadu" },

      // Hrubá stavba
      { category: "Hrubá stavba", subcategory: "Zesílení konstrukcí", phase: HRUBA_STAVBA, required: false, planCost: 80000, flexibilityPercent: 30, planDays: 21, note: "Zesílení nosných stěn a stropů (pokud potřeba)" },
      { category: "Hrubá stavba", subcategory: "Vnitřní omítky - materiál", phase: HRUBA_STAVBA, required: false, planCost: 60000, flexibilityPercent: 20, planDays: 7, note: "Maltové směsi, dodatkový materiál" },
      { category: "Hrubá stavba", subcategory: "Vnitřní omítky - práce", phase: HRUBA_STAVBA, required: false, planCost: 90000, flexibilityPercent: 15, planDays: 14 },
      { category: "Hrubá stavba", subcategory: "Podlahy - betonová místost", phase: HRUBA_STAVBA, required: false, planCost: 40000, flexibilityPercent: 20, planDays: 5, note: "Hrubé podlahy, vyrovnání" },

      // Rozvody a sítě
      { category: "Rozvody a sítě", subcategory: "Rozvody vody", phase: HRUBA_STAVBA, required: false, planCost: 50000, flexibilityPercent: 30, planDays: 7 },
      { category: "Rozvody a sítě", subcategory: "Odpadní potrubí", phase: HRUBA_STAVBA, required: false, planCost: 40000, flexibilityPercent: 25, planDays: 5 },
      { category: "Rozvody a sítě", subcategory: "Elektroinstalace", phase: HRUBA_STAVBA, required: false, planCost: 120000, flexibilityPercent: 25, planDays: 14, note: "Rozvody, zásuvky, vypínače, jističové skříně" },
      { category: "Rozvody a sítě", subcategory: "Datové rozvody", phase: HRUBA_STAVBA, required: false, planCost: 20000, flexibilityPercent: 30, planDays: 3, note: "Internet, TV, síťové rozvody" },
      { category: "Rozvody a sítě", subcategory: "Vytápění - zdroj", phase: HRUBA_STAVBA, required: false, planCost: 150000, flexibilityPercent: 40, planDays: 5, note: "Kotel/tepelne čerpadlo/podlahové topení" },

      // Zabydlování
      { category: "Zabydlování", subcategory: "Sádrokarton - materiál", phase: ZABYDLOVANI, required: false, planCost: 40000, flexibilityPercent: 20, planDays: 3 },
      { category: "Zabydlování", subcategory: "Sádrokarton - práce", phase: ZABYDLOVANI, required: false, planCost: 60000, flexibilityPercent: 15, planDays: 10 },
      { category: "Zabydlování", subcategory: "Dveře a zárubně", phase: ZABYDLOVANI, required: false, planCost: 60000, flexibilityPercent: 20, planDays: 5 },
      { category: "Zabydlování", subcategory: "Podlahové krytiny", phase: ZABYDLOVANI, required: false, planCost: 80000, flexibilityPercent: 25, planDays: 7, note: "Laminát, dlažba, koberec" },
      { category: "Zabydlování", subcategory: "Malování", phase: ZABYDLOVANI, required: false, planCost: 35000, flexibilityPercent: 15, planDays: 7 },
      { category: "Zabydlování", subcategory: "Kuchyň", phase: ZABYDLOVANI, required: false, planCost: 100000, flexibilityPercent: 30, planDays: 14 },
      { category: "Zabydlování", subcategory: "Koupelna", phase: ZABYDLOVANI, required: false, planCost: 80000, flexibilityPercent: 30, planDays: 14, note: "Vana/sprcha, WC, umyvadlo, dlažba" },
      { category: "Zabydlování", subcategory: "Sanita", phase: ZABYDLOVANI, required: false, planCost: 30000, flexibilityPercent: 20, planDays: 3 },

      // Do budoucna
      { category: "Do budoucna", subcategory: "Zahrada a terasa", phase: DO_BUDOUCNA, required: false, planCost: 50000, flexibilityPercent: 100, planDays: 10 },
      { category: "Do budoucna", subcategory: "Mobiliář", phase: DO_BUDOUCNA, required: false, planCost: 80000, flexibilityPercent: 100, planDays: 14 },
      { category: "Do budoucna", subcategory: "Inteligentní dům", phase: DO_BUDOUCNA, required: false, planCost: 40000, flexibilityPercent: 100, planDays: 7, note: "Smart home, automatizace" },
    ],
  },
  {
    type: "new_build",
    label: "Nová stavba",
    description: "Výstavba nového domu od základů.",
    items: [
      // Příprava
      { category: "Projekt a příprava", subcategory: "Geodet", phase: PRIPRAVA, required: true, planCost: 20000, flexibilityPercent: 10, planDays: 7, note: "Zaměření pozemku" },
      { category: "Projekt a příprava", subcategory: "Geologický průzkum", phase: PRIPRAVA, required: true, planCost: 30000, flexibilityPercent: 20, planDays: 14, note: "Průzkum podloží pro foundation" },
      { category: "Projekt a příprava", subcategory: "Architekt - Projekt", phase: PRIPRAVA, required: true, planCost: 200000, flexibilityPercent: 15, planDays: 90, note: "Kompletní projektová dokumentace" },
      { category: "Projekt a příprava", subcategory: "Statický posudek", phase: PRIPRAVA, required: true, planCost: 40000, flexibilityPercent: 15, planDays: 21 },
      { category: "Projekt a příprava", subcategory: "Stavební povolení", phase: PRIPRAVA, required: true, planCost: 30000, flexibilityPercent: 10, planDays: 90, note: "Úřady, poplatky" },
      { category: "Projekt a příprava", subcategory: "Inženýrské sítě - připojení", phase: PRIPRAVA, required: true, planCost: 80000, flexibilityPercent: 30, planDays: 60, note: "Připojení vody, elektřiny, plynu, odpadů" },

      // Hrubá stavba
      { category: "Hrubá stavba", subcategory: "Zemní práce a základ", phase: HRUBA_STAVBA, required: true, planCost: 200000, flexibilityPercent: 30, planDays: 21, note: "Výkop, základová deska" },
      { category: "Hrubá stavba", subcategory: "Zdění - materiál", phase: HRUBA_STAVBA, required: true, planCost: 150000, flexibilityPercent: 20, planDays: 7, note: "Cihly, tvárnice, malta" },
      { category: "Hrubá stavba", subcategory: "Zdění - práce", phase: HRUBA_STAVBA, required: true, planCost: 250000, flexibilityPercent: 15, planDays: 45, note: "Obvodové i vnitřní zdi" },
      { category: "Hrubá stavba", subcategory: "Střecha - konstrukce", phase: HRUBA_STAVBA, required: true, planCost: 180000, flexibilityPercent: 20, planDays: 14, note: "Krov, klempíř" },
      { category: "Hrubá stavba", subcategory: "Střecha - krytina", phase: HRUBA_STAVBA, required: true, planCost: 120000, flexibilityPercent: 15, planDays: 7, note: "Tašky, folie, doplňky" },
      { category: "Hrubá stavba", subcategory: "Okna a dveře", phase: HRUBA_STAVBA, required: true, planCost: 150000, flexibilityPercent: 20, planDays: 7 },
      { category: "Hrubá stavba", subcategory: "Vnitřní omítky", phase: HRUBA_STAVBA, required: false, planCost: 120000, flexibilityPercent: 15, planDays: 21 },
      { category: "Hrubá stavba", subcategory: "Fasáda", phase: HRUBA_STAVBA, required: false, planCost: 200000, flexibilityPercent: 20, planDays: 21, note: "Zateplení, omítka, barva" },

      // Rozvody a sítě
      { category: "Rozvody a sítě", subcategory: "Rozvody vody", phase: HRUBA_STAVBA, required: false, planCost: 80000, flexibilityPercent: 25, planDays: 10 },
      { category: "Rozvody a sítě", subcategory: "Odpadní potrubí", phase: HRUBA_STAVBA, required: false, planCost: 60000, flexibilityPercent: 20, planDays: 7 },
      { category: "Rozvody a sítě", subcategory: "Elektroinstalace", phase: HRUBA_STAVBA, required: false, planCost: 180000, flexibilityPercent: 20, planDays: 21 },
      { category: "Rozvody a sítě", subcategory: "Vytápění - zdroj", phase: HRUBA_STAVBA, required: false, planCost: 250000, flexibilityPercent: 30, planDays: 10, note: "Tepelné čerpadlo nebo kotel" },
      { category: "Rozvody a sítě", subcategory: "Podlahové topení", phase: HRUBA_STAVBA, required: false, planCost: 120000, flexibilityPercent: 20, planDays: 10 },

      // Zabydlování
      { category: "Zabydlování", subcategory: "Sádrokartony", phase: ZABYDLOVANI, required: false, planCost: 100000, flexibilityPercent: 20, planDays: 14 },
      { category: "Zabydlování", subcategory: "Podlahové krytiny", phase: ZABYDLOVANI, required: false, planCost: 120000, flexibilityPercent: 25, planDays: 10 },
      { category: "Zabydlování", subcategory: "Dveře a kování", phase: ZABYDLOVANI, required: false, planCost: 80000, flexibilityPercent: 20, planDays: 7 },
      { category: "Zabydlování", subcategory: "Malování", phase: ZABYDLOVANI, required: false, planCost: 50000, flexibilityPercent: 15, planDays: 10 },
      { category: "Zabydlování", subcategory: "Kuchyně", phase: ZABYDLOVANI, required: false, planCost: 150000, flexibilityPercent: 30, planDays: 21 },
      { category: "Zabydlování", subcategory: "Koupelny", phase: ZABYDLOVANI, required: false, planCost: 100000, flexibilityPercent: 30, planDays: 14 },
      { category: "Zabydlování", subcategory: "Schodiště", phase: ZABYDLOVANI, required: false, planCost: 80000, flexibilityPercent: 25, planDays: 14 },

      // Do budoucna
      { category: "Do budoucna", subcategory: "Zahrada a plot", phase: DO_BUDOUCNA, required: false, planCost: 100000, flexibilityPercent: 100, planDays: 21 },
      { category: "Do budoucna", subcategory: "Příjezdová cesta", phase: DO_BUDOUCNA, required: false, planCost: 80000, flexibilityPercent: 50, planDays: 7 },
      { category: "Do budoucna", subcategory: "Mobiliář", phase: DO_BUDOUCNA, required: false, planCost: 120000, flexibilityPercent: 100, planDays: 21 },
    ],
  },
  {
    type: "interior",
    label: "Interiér",
    description: "Vybavení a úpravy interiéru (malování, podlahy, vybavení).",
    items: [
      { category: "Příprava", subcategory: "Návrh interiéru", phase: PRIPRAVA, required: true, planCost: 40000, flexibilityPercent: 20, planDays: 21, note: "Interiérový designér" },
      { category: "Příprava", subcategory: "Výběr materiálů", phase: PRIPRAVA, required: false, planCost: 5000, flexibilityPercent: 50, planDays: 14, note: "Vzorníky, výběr" },
      { category: "Příprava", subcategory: "Nátěry - materiál", phase: PRIPRAVA, required: false, planCost: 15000, flexibilityPercent: 20, planDays: 3 },
      { category: "Demolice", subcategory: "Odstranění starých podlah a nábytku", phase: DEMOLICE, required: false, planCost: 20000, flexibilityPercent: 30, planDays: 5 },
      { category: "Demolice", subcategory: "Odvoz", phase: DEMOLICE, required: false, planCost: 8000, flexibilityPercent: 30, planDays: 2 },
      { category: "Zabydlování", subcategory: "Malování stěn", phase: ZABYDLOVANI, required: true, planCost: 30000, flexibilityPercent: 15, planDays: 7 },
      { category: "Zabydlování", subcategory: "Podlahy - laminát", phase: ZABYDLOVANI, required: false, planCost: 50000, flexibilityPercent: 20, planDays: 5 },
      { category: "Zabydlování", subcategory: "Podlahy - dlažba", phase: ZABYDLOVANI, required: false, planCost: 40000, flexibilityPercent: 20, planDays: 5, note: "Koupelna, kuchyň" },
      { category: "Zabydlování", subcategory: "Sádrokarton prvky", phase: ZABYDLOVANI, required: false, planCost: 30000, flexibilityPercent: 25, planDays: 5, note: "Příčky, podhledy" },
      { category: "Zabydlování", subcategory: "Dveře", phase: ZABYDLOVANI, required: false, planCost: 40000, flexibilityPercent: 20, planDays: 3 },
      { category: "Zabydlování", subcategory: "Kuchyňská linka", phase: ZABYDLOVANI, required: false, planCost: 120000, flexibilityPercent: 30, planDays: 14 },
      { category: "Zabydlování", subcategory: "Vestavěné skříně", phase: ZABYDLOVANI, required: false, planCost: 60000, flexibilityPercent: 25, planDays: 14 },
      { category: "Zabydlování", subcategory: "Osvětlení", phase: ZABYDLOVANI, required: false, planCost: 25000, flexibilityPercent: 25, planDays: 3 },
      { category: "Zabydlování", subcategory: "Koupelna - zařízení", phase: ZABYDLOVANI, required: false, planCost: 60000, flexibilityPercent: 30, planDays: 7 },
      { category: "Zabydlování", subcategory: "Nábytek", phase: ZABYDLOVANI, required: false, planCost: 80000, flexibilityPercent: 100, planDays: 14 },
      { category: "Do budoucna", subcategory: "Dekorace a doplňky", phase: DO_BUDOUCNA, required: false, planCost: 20000, flexibilityPercent: 100, planDays: 7 },
    ],
  },
  {
    type: "extension",
    label: "Přístavba",
    description: "Přístavba k existujícímu objektu (nástavba, přístavba garáže, zimní zahrada).",
    items: [
      { category: "Projekt a příprava", subcategory: "Architekt - Projekt", phase: PRIPRAVA, required: true, planCost: 80000, flexibilityPercent: 20, planDays: 45 },
      { category: "Projekt a příprava", subcategory: "Statický posudek", phase: PRIPRAVA, required: true, planCost: 30000, flexibilityPercent: 20, planDays: 14, note: "Posouzení stávající konstrukce" },
      { category: "Projekt a příprava", subcategory: "Stavební povolení", phase: PRIPRAVA, required: true, planCost: 20000, flexibilityPercent: 10, planDays: 60 },
      { category: "Hrubá stavba", subcategory: "Zemní práce", phase: HRUBA_STAVBA, required: true, planCost: 60000, flexibilityPercent: 30, planDays: 7 },
      { category: "Hrubá stavba", subcategory: "Základ", phase: HRUBA_STAVBA, required: true, planCost: 100000, flexibilityPercent: 25, planDays: 10 },
      { category: "Hrubá stavba", subcategory: "Zdění", phase: HRUBA_STAVBA, required: true, planCost: 120000, flexibilityPercent: 20, planDays: 21 },
      { category: "Hrubá stavba", subcategory: "Střecha", phase: HRUBA_STAVBA, required: true, planCost: 100000, flexibilityPercent: 20, planDays: 10 },
      { category: "Hrubá stavba", subcategory: "Okna a dveře", phase: HRUBA_STAVBA, required: false, planCost: 50000, flexibilityPercent: 20, planDays: 5 },
      { category: "Hrubá stavba", subcategory: "Propojení s existujícím objektem", phase: HRUBA_STAVBA, required: false, planCost: 40000, flexibilityPercent: 30, planDays: 7, note: "Průraz, izolace, dilatace" },
      { category: "Rozvody a sítě", subcategory: "Elektroinstalace", phase: HRUBA_STAVBA, required: false, planCost: 50000, flexibilityPercent: 20, planDays: 7 },
      { category: "Rozvody a sítě", subcategory: "Vytápění", phase: HRUBA_STAVBA, required: false, planCost: 60000, flexibilityPercent: 25, planDays: 5, note: "Prodloužení stávajícího vytápění" },
      { category: "Zabydlování", subcategory: "Omítky", phase: ZABYDLOVANI, required: false, planCost: 40000, flexibilityPercent: 15, planDays: 7 },
      { category: "Zabydlování", subcategory: "Podlahy", phase: ZABYDLOVANI, required: false, planCost: 40000, flexibilityPercent: 20, planDays: 5 },
      { category: "Zabydlování", subcategory: "Malování", phase: ZABYDLOVANI, required: false, planCost: 20000, flexibilityPercent: 15, planDays: 5 },
      { category: "Zabydlování", subcategory: "Fasáda", phase: ZABYDLOVANI, required: false, planCost: 60000, flexibilityPercent: 20, planDays: 7, note: "Zateplení a sjednocení s existujícím objektem" },
    ],
  },
  {
    type: "apartment_2plus1",
    label: "Rekonstrukce bytu 2+1",
    description: "Kompletní rekonstrukce bytu 2+1 (~70 m²) — demolice, rozvody, koupelna, kuchyně, podlahy, malování.",
    items: [
      // Příprava
      { category: "Projekt a příprava", subcategory: "Projekt rekonstrukce", phase: PRIPRAVA, required: true, planCost: 25000, flexibilityPercent: 25, planDays: 21, note: "Projekt a ohlášení stavebního úřadu (pokud je potřeba)" },

      // Demolice
      { category: "Demolice", subcategory: "Demolice - podlahy, omítky, příčky", phase: DEMOLICE, required: true, planCost: 35000, flexibilityPercent: 30, planDays: 5, note: "Odstranění stávajících podlah, omítek a příček" },
      { category: "Demolice", subcategory: "Kontejner a odvoz suti", phase: DEMOLICE, required: true, planCost: 12000, flexibilityPercent: 20, planDays: 3 },

      // Hrubá stavba
      { category: "Hrubá stavba", subcategory: "Vnitřní omítky - materiál", phase: HRUBA_STAVBA, required: false, planCost: 25000, flexibilityPercent: 20, planDays: 3 },
      { category: "Hrubá stavba", subcategory: "Vnitřní omítky - práce", phase: HRUBA_STAVBA, required: true, planCost: 45000, flexibilityPercent: 15, planDays: 10 },
      { category: "Hrubá stavba", subcategory: "Sádrokarton příčky - materiál", phase: HRUBA_STAVBA, required: false, planCost: 20000, flexibilityPercent: 20, planDays: 2 },
      { category: "Hrubá stavba", subcategory: "Sádrokarton příčky - práce", phase: HRUBA_STAVBA, required: false, planCost: 30000, flexibilityPercent: 15, planDays: 7 },

      // Rozvody a sítě
      { category: "Rozvody a sítě", subcategory: "Elektroinstalace", phase: HRUBA_STAVBA, required: true, planCost: 90000, flexibilityPercent: 20, planDays: 10, note: "Rozvody, zásuvky, vypínače, jističové skříně" },
      { category: "Rozvody a sítě", subcategory: "Rozvody vody a odpadu", phase: HRUBA_STAVBA, required: true, planCost: 45000, flexibilityPercent: 25, planDays: 5 },
      { category: "Rozvody a sítě", subcategory: "Vytápění - úprava radiátorů", phase: HRUBA_STAVBA, required: false, planCost: 35000, flexibilityPercent: 30, planDays: 5, note: "Výměna radiátorů a úprava rozvodů" },

      // Koupelna
      { category: "Koupelna", subcategory: "Obklady a dlažba - materiál i práce", phase: ZABYDLOVANI, required: false, planCost: 40000, flexibilityPercent: 20, planDays: 5 },
      { category: "Koupelna", subcategory: "Vana/sprcha, WC, umyvadlo", phase: ZABYDLOVANI, required: true, planCost: 40000, flexibilityPercent: 25, planDays: 3 },
      { category: "Koupelna", subcategory: "Práce - montáž", phase: ZABYDLOVANI, required: false, planCost: 30000, flexibilityPercent: 20, planDays: 7 },

      // Kuchyně
      { category: "Kuchyně", subcategory: "Kuchyňská linka - dodávka", phase: ZABYDLOVANI, required: true, planCost: 100000, flexibilityPercent: 25, planDays: 21, note: "Včetně montáže" },
      { category: "Kuchyně", subcategory: "Spotřebiče", phase: ZABYDLOVANI, required: false, planCost: 55000, flexibilityPercent: 30, planDays: 7, note: "Sporák, digestoř, lednice, myčka" },
      { category: "Kuchyně", subcategory: "Instalace a připojení", phase: ZABYDLOVANI, required: false, planCost: 15000, flexibilityPercent: 20, planDays: 3 },

      // Podlahy
      { category: "Podlahy", subcategory: "Laminát - materiál i práce", phase: ZABYDLOVANI, required: true, planCost: 50000, flexibilityPercent: 20, planDays: 5 },
      { category: "Podlahy", subcategory: "Dlažba (koupelna, kuchyň)", phase: ZABYDLOVANI, required: false, planCost: 25000, flexibilityPercent: 20, planDays: 4 },

      // Malování
      { category: "Malování", subcategory: "Stěny a stropy", phase: ZABYDLOVANI, required: true, planCost: 40000, flexibilityPercent: 15, planDays: 7 },

      // Do budoucna
      { category: "Do budoucna", subcategory: "Drobné opravy a rezerva", phase: DO_BUDOUCNA, required: false, planCost: 30000, flexibilityPercent: 100, planDays: 5, note: "Rezerva na nenadálé práce" },
    ],
  },
  {
    type: "bathroom",
    label: "Rekonstrukce koupelny",
    description: "Kompletní rekonstrukce koupelny (~5 m²) — demolice, rozvody, obklady, vybavení, elektro.",
    items: [
      // Příprava
      { category: "Příprava", subcategory: "Projekt koupelny", phase: PRIPRAVA, required: true, planCost: 8000, flexibilityPercent: 30, planDays: 5, note: "Návrh, zaměření, výběr materiálů" },

      // Demolice
      { category: "Demolice", subcategory: "Demolice staré koupelny", phase: DEMOLICE, required: true, planCost: 8000, flexibilityPercent: 30, planDays: 2, note: "Odstranění obkladů, dlažby, starého vybavení" },
      { category: "Demolice", subcategory: "Odvoz suti a kontejner", phase: DEMOLICE, required: true, planCost: 4000, flexibilityPercent: 20, planDays: 1 },

      // Voda a odpad
      { category: "Voda a odpad", subcategory: "Rozvody vody", phase: HRUBA_STAVBA, required: true, planCost: 12000, flexibilityPercent: 25, planDays: 3, note: "Teplá a studená voda, včetně přípojek" },
      { category: "Voda a odpad", subcategory: "Odpadní potrubí", phase: HRUBA_STAVBA, required: true, planCost: 10000, flexibilityPercent: 20, planDays: 2 },

      // Obklady
      { category: "Obklady", subcategory: "Obklad a dlažba - materiál", phase: HRUBA_STAVBA, required: true, planCost: 15000, flexibilityPercent: 20, planDays: 2, note: "Obklad stěn, dlažba na podlaze" },
      { category: "Obklady", subcategory: "Obklad a dlažba - práce", phase: HRUBA_STAVBA, required: true, planCost: 20000, flexibilityPercent: 15, planDays: 5 },

      // Elektro
      { category: "Elektro", subcategory: "Elektroinstalace koupelny", phase: HRUBA_STAVBA, required: true, planCost: 10000, flexibilityPercent: 25, planDays: 2, note: "Zásuvky a osvětlení IP54" },

      // Vybavení
      { category: "Vybavení", subcategory: "Vana/sprcha, WC, umyvadlo", phase: ZABYDLOVANI, required: true, planCost: 26000, flexibilityPercent: 30, planDays: 1, note: "Sanitární keramika a baterie" },
      { category: "Vybavení", subcategory: "Montáž vybavení - práce", phase: ZABYDLOVANI, required: false, planCost: 8000, flexibilityPercent: 20, planDays: 2 },
    ],
  },
  {
    type: "roof",
    label: "Rekonstrukce střechy",
    description: "Kompletní výměna střechy — demolice, krov, izolace, krytina, klempíř.",
    items: [
      // Příprava
      { category: "Příprava", subcategory: "Průzkum a projekt střechy", phase: PRIPRAVA, required: true, planCost: 20000, flexibilityPercent: 20, planDays: 14, note: "Včetně statického posudku krovu" },

      // Demolice staré střechy
      { category: "Demolice staré střechy", subcategory: "Demolice staré krytiny a odvoz", phase: DEMOLICE, required: true, planCost: 30000, flexibilityPercent: 30, planDays: 4, note: "Odstranění tašek, latí, folií, kontejner" },

      // Krov
      { category: "Krov", subcategory: "Oprava a výměna krovu", phase: HRUBA_STAVBA, required: true, planCost: 60000, flexibilityPercent: 25, planDays: 10, note: "Výměna poškozených trámů, impregnace" },

      // Izolace
      { category: "Izolace", subcategory: "Hydroizolace - folie a parozábrana", phase: HRUBA_STAVBA, required: true, planCost: 25000, flexibilityPercent: 20, planDays: 3, note: "Podkrovní a parotěsné fólie" },
      { category: "Izolace", subcategory: "Tepelná izolace", phase: HRUBA_STAVBA, required: false, planCost: 30000, flexibilityPercent: 30, planDays: 4, note: "Minerální vlna mezi krokve" },

      // Krytina
      { category: "Krytina", subcategory: "Krytina - materiál (tašky)", phase: ZABYDLOVANI, required: true, planCost: 80000, flexibilityPercent: 15, planDays: 5, note: "Betónové tašky, hřebeny, doplňky" },
      { category: "Krytina", subcategory: "Krytina - práce", phase: ZABYDLOVANI, required: true, planCost: 35000, flexibilityPercent: 15, planDays: 5 },

      // Klempíř
      { category: "Klempíř", subcategory: "Klempířské prvky - materiál a práce", phase: ZABYDLOVANI, required: true, planCost: 25000, flexibilityPercent: 20, planDays: 3, note: "Římsy, svody, háky" },
    ],
  },
];

export function getTemplate(type: string, scope?: string): ProjectTemplate | null {
  const template = PROJECT_TEMPLATES.find((t) => t.type === type);
  if (!template) return null;

  // For partial reconstruction scope, filter items
  if (type === "reconstruction" && scope) {
    if (scope === "partial") {
      // For partial, keep only the most common items
      return {
        ...template,
        items: template.items.filter(
          (it) =>
            it.category === "Projekt a příprava" ||
            it.category === "Demolice" ||
            it.subcategory === "Elektroinstalace" ||
            it.subcategory === "Rozvody vody" ||
            it.category === "Zabydlování",
        ),
      };
    }
  }

  return template;
}
