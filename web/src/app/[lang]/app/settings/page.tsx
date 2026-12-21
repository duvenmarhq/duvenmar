import { Settings } from "@/components/app/Settings";
import { loadPage } from "@/lib/page";

export default async function SettingsPage({ params }: PageProps<"/[lang]/app/settings">) {
  const { lang, t } = await loadPage(params);
  return <Settings lang={lang} t={t} />;
}
