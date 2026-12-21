import type { MetadataRoute } from "next";
import { locales, localeTag } from "@/i18n/config";
import { SITE_URL } from "@/lib/site";

const PATHS = ["", "/proof", "/analytics", "/status", "/docs", "/roadmap", "/brand", "/security", "/terms", "/privacy", "/links"];

export default function sitemap(): MetadataRoute.Sitemap {
  return PATHS.flatMap((p) =>
    locales.map((l) => ({
      url: `${SITE_URL}/${l}${p}`,
      changeFrequency: p ? ("monthly" as const) : ("weekly" as const),
      priority: p ? 0.6 : 1,
      alternates: { languages: Object.fromEntries(locales.map((x) => [localeTag[x], `${SITE_URL}/${x}${p}`])) },
    })),
  );
}
