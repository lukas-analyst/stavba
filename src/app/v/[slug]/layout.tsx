import { PublicProviders } from "@/components/public-providers";
import { detectLocaleFromRequest } from "@/i18n/detect";

// =====================================================================
// Layout for public viewer pages (`/v/[slug]`)
// ---------------------------------------------------------------------
// Same as /p/[slug] layout — detects locale from cookie + Accept-Language,
// wraps in PublicProviders (NextIntl + Session). URL stays clean.
// =====================================================================

export default async function PublicViewerLayout({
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
