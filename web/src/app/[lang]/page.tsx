import { notFound } from "next/navigation";
import { hasLocale } from "@/i18n/config";
import { getDictionary } from "@/i18n/dictionaries";
import { Footer } from "@/components/site/Footer";
import { SignatureHero } from "@/components/hero/SignatureHero";
import { Landing } from "@/components/landing/Landing";
import { Motion } from "@/components/landing/Motion";
import { Chrome } from "@/components/site/Chrome";

export default async function Home({ params }: PageProps<"/[lang]">) {
  const { lang } = await params;
  if (!hasLocale(lang)) notFound();
  const t = await getDictionary(lang);
  return (
    <div data-theme="dark" style={{ background: "transparent" }}>
      <Motion />
      <Chrome lang={lang} t={t} />
      <main id="main">
        <SignatureHero lang={lang} t={t} />
        <Landing lang={lang} t={t} />
      </main>
      <Footer lang={lang} t={t} minimal />
    </div>
  );
}
