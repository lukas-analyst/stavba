import { PublicProviders } from "@/components/public-providers";
import { detectLocaleFromRequest } from "@/i18n/detect";

// =====================================================================
// Layout for /privacy — public Privacy Policy page (locale-exempt)
// =====================================================================

export default async function PrivacyLayout({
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
