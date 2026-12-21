import "server-only";
import type { Locale } from "./config";

const dictionaries = {
  en: () => import("./messages/en.json").then((m) => m.default),
  zh: () => import("./messages/zh.json").then((m) => m.default),
  ko: () => import("./messages/ko.json").then((m) => m.default),
  ja: () => import("./messages/ja.json").then((m) => m.default),
};

export type Dictionary = Awaited<ReturnType<(typeof dictionaries)["en"]>>;

export const getDictionary = async (locale: Locale): Promise<Dictionary> =>
  dictionaries[locale]();
