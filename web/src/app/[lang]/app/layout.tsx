import type { Metadata } from "next";
import { AppShell } from "@/components/app/AppShell";
import { loadPage } from "@/lib/page";

export const metadata: Metadata = { title: "App", robots: { index: false, follow: false } };

export default async function AppLayout({ children, params }: LayoutProps<"/[lang]/app">) {
  const { lang, t } = await loadPage(params);
  return (
    <AppShell lang={lang} t={t.app} prefs={t.prefs}>
      {children}
    </AppShell>
  );
}
