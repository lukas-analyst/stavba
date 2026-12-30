import { NextResponse } from "next/server";
import { getTranslations } from "next-intl/server";
import { requireVerifiedUser } from "@/lib/authz";
import { checkRateLimit, getClientIp } from "@/lib/rate-limit";

// GET /api/ares?q={ico nebo nazev}
// Vyhledává české firmy v ARES (Registr ekonomických subjektů).
//
// ARES API vyžaduje API klíč od 2024. Registrace je zdarma na:
// https://ares.gov.cz/ekonomicke-subjekty-v-rest/api-uzivatel
//
// Pokud ARES_API_KEY není nastaven, endpoint vrátí { results: [], needsApiKey: true }
// a uživatel může zadat firmu manuálně.
//
// SECURITY: Requires an authenticated, verified user. ARES lookups are a
// privileged operation (we forward our API key to the ARES service on the
// user's behalf).
//
// SECURITY (audit fix H6): added rate-limit (20 / minute per user+IP).
// Without it, a single authenticated user (or attacker with stolen
// credentials) could exhaust the ARES quota or trigger upstream
// throttling, breaking the feature for all users.

// Rate-limit: 20 lookups / minute per user+IP. A user typing in a
// contact dialog might fire a few keystroke-debounced queries; 20/min
// is generous for that. Keyed by user.id + IP for the same reasons
// as `/api/projects/[id]/request-access`.
const ARES_RATE_LIMIT = {
  windowMs: 60 * 1000, // 1 minute
  max: 20,
} as const;

export async function GET(request: Request) {
  const { user, response } = await requireVerifiedUser();
  // `response!` — when auth fails, the helper ALWAYS returns a NextResponse
  // (a null response with a null user is impossible by its contract).
  if (response || !user) return response!;

  const t = await getTranslations("api.errors");
  try {
    // Rate-limit per user + IP. Done AFTER auth so we have user.id.
    const ip = getClientIp(request);
    const rl = checkRateLimit(`ares:${user.id}:${ip}`, ARES_RATE_LIMIT);
    if (rl.limited) {
      const minutes = Math.max(1, Math.ceil(rl.retryAfter / 60));
      return NextResponse.json(
        { error: t("auth.rateLimit.requests", { minutes }) },
        {
          status: 429,
          headers: { "Retry-After": String(rl.retryAfter) },
        },
      );
    }

    const { searchParams } = new URL(request.url);
    const q = searchParams.get("q")?.trim() ?? "";

    if (q.length < 2) {
      return NextResponse.json({ results: [] });
    }

    const apiKey = process.env.ARES_API_KEY;

    if (!apiKey) {
      // No API key — return empty results with flag
      return NextResponse.json({
        results: [],
        needsApiKey: true,
        message: t("ares.apiKeyMissing"),
      });
    }

    // Detekce zda je vstup IČO (číslo, 6-8 znaků)
    const isIco = /^\d{6,8}$/.test(q.replace(/\s/g, ""));

    let aresUrl: string;

    if (isIco) {
      const ico = q.replace(/\s/g, "").padStart(8, "0");
      aresUrl = `https://ares.gov.cz/ekonomicke-subjekty-v-rest/api/ekonomicke-subjekty/${ico}`;
    } else {
      aresUrl = `https://ares.gov.cz/ekonomicke-subjekty-v-rest/api/ekonomicke-subjekty?vyhledat=${encodeURIComponent(q)}&max=10`;
    }

    const resp = await fetch(aresUrl, {
      headers: {
        "Accept": "application/json",
        "Authorization": `Bearer ${apiKey}`,
        "User-Agent": "Stavba/1.0",
      },
      signal: AbortSignal.timeout(8000),
    });

    if (!resp.ok) {
      console.error("ARES API error:", resp.status);
      return NextResponse.json({
        results: [],
        error: t("ares.apiUnavailable"),
      }, { status: 502 });
    }

    const data = await resp.json();

    let results: AresCompany[] = [];

    if (isIco) {
      const subjekt = data as AresEkonomickySubjekt;
      if (subjekt?.ico) {
        results = [normalizeAres(subjekt)];
      }
    } else {
      const seznam = (data as AresSearchResponse)?.ekonomickeSubjekty ??
                     (data as any)?.ekonomickeSubjekty ?? [];
      results = seznam.map(normalizeAres);
    }

    return NextResponse.json({ results });
  } catch (error) {
    console.error("ARES search error:", error);
    return NextResponse.json({ results: [], error: t("ares.searchError") }, { status: 500 });
  }
}

// ===== Typy =====
type AresEkonomickySubjekt = {
  ico: string;
  dic?: string;
  obchodniJmeno?: string;
  nazev?: string;
  sidlo?: {
    nazevUlice?: string;
    cisloDomovni?: string;
    cisloOrientacni?: string;
    obec?: string;
    psc?: string;
    nazevKraje?: string;
  };
  pravniForma?: string;
};

type AresSearchResponse = {
  ekonomickeSubjekty?: AresEkonomickySubjekt[];
};

type AresCompany = {
  ico: string;
  dic: string | null;
  name: string;
  address: string | null;
  city: string | null;
  zip: string | null;
  street: string | null;
  legalForm: string | null;
};

function normalizeAres(s: AresEkonomickySubjekt): AresCompany {
  const sidlo = s.sidlo;
  const streetParts = [
    sidlo?.nazevUlice,
    [sidlo?.cisloDomovni, sidlo?.cisloOrientacni].filter(Boolean).join("/"),
  ].filter(Boolean).join(" ");

  const address = [streetParts, sidlo?.psc, sidlo?.obec].filter(Boolean).join(", ");

  return {
    ico: s.ico,
    dic: s.dic ?? null,
    name: s.obchodniJmeno ?? s.nazev ?? "Neznámá firma",
    address: address || null,
    city: sidlo?.obec ?? null,
    zip: sidlo?.psc ?? null,
    street: streetParts || null,
    legalForm: s.pravniForma ?? null,
  };
}
