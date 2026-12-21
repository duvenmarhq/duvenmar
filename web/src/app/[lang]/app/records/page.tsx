import { Records } from "@/components/app/Records";
import { loadPage } from "@/lib/page";

export default async function RecordsPage({ params }: PageProps<"/[lang]/app/records">) {
  const { lang, t } = await loadPage(params);
  return <Records lang={lang} t={t} />;
}
