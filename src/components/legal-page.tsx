"use client";

import Link from "next/link";
import { useTranslations } from "next-intl";
import { LanguageSwitcher } from "@/components/language-switcher";
import { ArrowLeft, LogIn } from "lucide-react";

// =====================================================================
// LegalPage — shared layout for Terms of Service and Privacy Policy
// ---------------------------------------------------------------------
// Renders a legal document from the `legal.*` translation namespace.
// The page is public (no auth required) and locale-exempt (clean URL
// like /terms or /privacy, no /cs/ prefix). Locale is detected server-side
// in the layout and passed to NextIntlClientProvider.
//
// Structure:
//   - Top bar: Logo + Language switcher
//   - Title + last updated date
//   - Czech binding notice (other languages are informational only)
//   - Content sections (title + paragraphs)
//   - Footer: "Back to app" + "Sign in" buttons
// =====================================================================

type LegalSection = {
  id: string;
  title: string;
  paragraphs: string[];
};

type LegalContent = {
  title: string;
  lastUpdated: string;
  intro: string;
  sections: LegalSection[];
};

export function LegalPage({
  content,
  namespace,
}: {
  content: LegalContent;
  namespace: "terms" | "privacy";
}) {
  const t = useTranslations("legal.common");

  return (
    <div className="min-h-screen bg-background">
      {/* Top bar — logo + language switcher */}
      <header className="sticky top-0 z-40 border-b border-outline-variant bg-surface-container-low">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <Link href="/" className="inline-flex items-center gap-2">
            <img src="/logo.svg" alt="Logo" className="h-8 w-8 rounded-lg" />
            <span className="type-title">{content.title}</span>
          </Link>
          <LanguageSwitcher />
        </div>
      </header>

      {/* Content */}
      <main className="mx-auto max-w-3xl px-4 py-8">
        {/* Title + last updated */}
        <h1 className="type-display mb-2">{content.title}</h1>
        <p className="type-body text-on-surface-variant mb-4">
          {content.lastUpdated}
        </p>

        {/* Czech binding notice — shown in all languages except Czech */}
        <CzechBindingNotice />

        {/* Intro paragraph */}
        {content.intro && (
          <p className="type-body text-on-surface-variant mb-8 leading-relaxed">
            {content.intro}
          </p>
        )}

        {/* Sections */}
        <div className="space-y-8">
          {content.sections.map((section) => (
            <section key={section.id} id={section.id}>
              <h2 className="type-headline mb-3">{section.title}</h2>
              <div className="space-y-3">
                {section.paragraphs.map((paragraph, idx) => (
                  <p
                    key={idx}
                    className="type-body text-on-surface-variant leading-relaxed"
                  >
                    {paragraph}
                  </p>
                ))}
              </div>
            </section>
          ))}
        </div>

        {/* Footer — back to app + sign in */}
        <div className="mt-12 flex flex-col gap-3 border-t border-outline-variant pt-6 sm:flex-row sm:items-center sm:justify-between">
          <Link
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full px-4 type-body font-medium text-on-surface-variant transition-colors hover:bg-surface-container-high"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("backToApp")}
          </Link>
          <Link
            href="/auth/login"
            className="inline-flex h-9 items-center gap-1.5 rounded-full bg-primary px-4 type-body font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            <LogIn className="h-4 w-4" />
            {t("signIn")}
          </Link>
        </div>
      </main>
    </div>
  );
}

// Show the "Czech is legally binding" notice in non-Czech locales.
// In Czech, this notice is not needed (it's the binding version itself).
function CzechBindingNotice() {
  const t = useTranslations("legal.common");
  // In Czech locale, czechBinding is an empty string — no notice needed.
  // In other locales, it contains the informational notice text.
  const text = t("czechBinding");
  if (!text) return null;
  return (
    <div className="mb-8 rounded-lg border border-outline-variant bg-surface-container-low p-4">
      <p className="type-label text-on-surface-variant leading-relaxed">
        {text}
      </p>
    </div>
  );
}
