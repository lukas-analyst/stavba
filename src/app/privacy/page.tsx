"use client";

import { useTranslations } from "next-intl";
import { LegalPage } from "@/components/legal-page";

// =====================================================================
// /privacy — Privacy Policy (public, locale-exempt)
// =====================================================================

export default function PrivacyPage() {
  const t = useTranslations("legal.privacy");

  const title = t("title");
  const lastUpdated = t("lastUpdated");
  const intro = t("intro");

  const sections = t.raw("sections") as Array<{
    id: string;
    title: string;
    paragraphs: string[];
  }>;

  return (
    <LegalPage
      namespace="privacy"
      content={{ title, lastUpdated, intro, sections }}
    />
  );
}
