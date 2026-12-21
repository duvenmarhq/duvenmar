import { Credits } from "@/components/app/Credits";
import { loadPage } from "@/lib/page";

export default async function CreditsPage({ params }: PageProps<"/[lang]/app/credits">) {
  const { lang, t } = await loadPage(params);
  return <Credits lang={lang} t={t} />;
}
