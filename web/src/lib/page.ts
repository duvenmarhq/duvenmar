import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { hasLocale, locales, localeTag, type Locale } from "@/i18n/config";
import { getDictionary, type Dictionary } from "@/i18n/dictionaries";

export async function loadPage(params: Promise<{ lang: string }>): Promise<{ lang: Locale; t: Dictionary }> {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  return { lang, t: await getDictionary(lang) };
}

/** Title, description and per-locale alternates for a sub-page. */
export async function pageMeta(params: Promise<{ lang: string }>, key: keyof Dictionary["pg"], path: string): Promise<Metadata> {
  const { lang } = await params;
  if (!hasLocale(lang)) return {};
  const t = await getDictionary(lang);
  const p = t.pg[key] as { title: string; lede?: string };
  const languages = Object.fromEntries(locales.map((l) => [localeTag[l], `/${l}${path}`]));
  return {
    title: p.title.replace(/\.$/, ""),
    description: p.lede,
    alternates: { canonical: `/${lang}${path}`, languages: { ...languages, "x-default": `/en${path}` } },
    openGraph: {
      siteName: "Duvenmar",
      type: "website",
      locale: localeTag[lang],
      url: `/${lang}${path}`,
      title: `${p.title.replace(/\.$/, "")} · Duvenmar`,
      description: p.lede,
      images: [{ url: "/og.jpg", width: 1200, height: 630, alt: "Duvenmar: an AI agent with a price on every step" }],
    },
  };
}
