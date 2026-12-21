import { Balance } from "@/components/app/Balance";
import { loadPage } from "@/lib/page";

export default async function BalancePage({ params }: PageProps<"/[lang]/app/balance">) {
  const { lang, t } = await loadPage(params);
  return <Balance lang={lang} t={t} />;
}
