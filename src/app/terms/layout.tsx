import { PublicProviders } from "@/components/public-providers";
import { detectLocaleFromRequest } from "@/i18n/detect";

// =====================================================================
// Layout for /terms — public Terms of Service page (locale-exempt)
// =====================================================================

export default async function TermsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const locale = await detectLocaleFromRequest();
  const messages = (await import(`@/messages/${locale}.json`)).default;

  return (
    <PublicProviders locale={locale} messages={messages}>
      {children}
    </PublicProviders>
  );
}
