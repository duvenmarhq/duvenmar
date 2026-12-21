import { Agent } from "@/components/app/Agent";
import { loadPage } from "@/lib/page";

export default async function AgentPage({ params }: PageProps<"/[lang]/app">) {
  const { lang, t } = await loadPage(params);
  return <Agent lang={lang} t={t.app} />;
}
