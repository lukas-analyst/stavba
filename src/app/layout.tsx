// =====================================================================
// Root layout — owns <html> + <body> with font variables
// ---------------------------------------------------------------------
// This root layout renders `<html>` and `<body>` with the Geist font
// CSS variables. This ensures ALL routes (including locale-exempt routes
// like /terms, /privacy, /invite/*) get the correct font — not just
// routes under [locale]/.
//
// The locale-aware layout (`[locale]/layout.tsx`) no longer renders
// <html>/<body> — it wraps children in NextIntlClientProvider + Providers.
// The `lang` attribute is set dynamically via a callback from the locale
// layout (see setLang pattern below).
//
// Note: `error.tsx`, `global-error.tsx`, `not-found.tsx`, and
// `loading.tsx` remain at the root level so they catch errors for ALL
// routes regardless of locale segment presence.
// =====================================================================

import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

// Preload fonts (avoid FOIT — Next.js handles subset inlining automatically).
const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});
const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

// Prevent SSG for the entire app. Auth pages use useSession() which
// returns undefined during static generation. Since this is an
// authenticated app, SSG provides no benefit.
export const dynamic = "force-dynamic";

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="cs" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} antialiased bg-background text-foreground`}
      >
        {children}
      </body>
    </html>
  );
}
