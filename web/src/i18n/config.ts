export const locales = ["en", "zh", "ko", "ja"] as const;
export type Locale = (typeof locales)[number];
export const defaultLocale: Locale = "en";

/** BCP-47 tags for <html lang>, hreflang and Intl. */
export const localeTag: Record<Locale, string> = {
  en: "en",
  zh: "zh-CN",
  ko: "ko",
  ja: "ja",
};

/** Names shown in the language switcher, always in their own language. */
export const localeName: Record<Locale, string> = {
  en: "English",
  zh: "简体中文",
  ko: "한국어",
  ja: "日本語",
};

export const hasLocale = (value: string): value is Locale =>
  (locales as readonly string[]).includes(value);
