import type { Metadata, Viewport } from "next";
import { notFound } from "next/navigation";
import "../globals.css";
import { hasLocale, locales, localeTag } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { zalando, redditMono } from "@/lib/fonts";
import { PREFS_SCRIPT } from "@/lib/prefs-script";
import { SITE_URL } from "@/lib/site";
import { PlumbTransition } from "@/components/site/PlumbTransition";


const OG = { url: "/og.jpg", width: 1200, height: 630, alt: "Duvenmar: an AI agent with a price on every step" };

export function generateStaticParams() {
  return locales.map((lang) => ({ lang }));
}

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0b0f0d" },
    { media: "(prefers-color-scheme: light)", color: "#ece8de" },
  ],
  width: "device-width",
  initialScale: 1,
};

export async function generateMetadata({ params }: LayoutProps<"/[lang]">): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  const languages = Object.fromEntries(locales.map((l) => [localeTag[l], `/${l}`]));
  return {
    metadataBase: new URL(SITE_URL),
    title: { default: t.meta.title, template: "%s · Duvenmar" },
    description: t.meta.description,
    alternates: { canonical: `/${lang}`, languages: { ...languages, "x-default": "/en" } },
    openGraph: { siteName: "Duvenmar", locale: localeTag[lang], type: "website", images: [OG] },
    twitter: { card: "summary_large_image", images: [OG.url] },
  };
}

export default async function RootLayout({ children, params }: LayoutProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  const fontVars = [zalando.variable, redditMono.variable].join(" ");
  return (
    <html lang={localeTag[lang]} data-theme="dark" data-tz="utc" className={fontVars} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: PREFS_SCRIPT }} />
      </head>
      <body>
        <a className="skip-link" href="#main">
          {t.a11y.skip}
        </a>
        {children}
        <PlumbTransition />
      </body>
    </html>
  );
}
