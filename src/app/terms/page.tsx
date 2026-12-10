"use client";

import { useTranslations } from "next-intl";
import { LegalPage } from "@/components/legal-page";

// =====================================================================
// /terms — Terms of Service (public, locale-exempt)
// =====================================================================

export default function TermsPage() {
  const t = useTranslations("legal.terms");

  // Read the structured content from translations
  const title = t("title");
  const lastUpdated = t("lastUpdated");
  const intro = t("intro");

  // Sections are stored as arrays in the JSON — use t.raw() to get
  // the full array structure (not just a single string).
  const sections = t.raw("sections") as Array<{
    id: string;
    title: string;
    paragraphs: string[];
  }>;

  return (
    <LegalPage
      namespace="terms"
      content={{ title, lastUpdated, intro, sections }}
    />
  );
}
