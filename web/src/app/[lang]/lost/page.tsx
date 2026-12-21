import type { Metadata } from "next";
import { OffPlumb } from "@/components/site/OffPlumb";

export const metadata: Metadata = {
  title: "Off plumb (404)",
  description: "This page does not exist on Duvenmar. Lot is still swinging; head back home.",
  robots: { index: false, follow: true },
};

export default async function Lost({ params }: PageProps<"/[lang]/lost">) {
  const { lang } = await params;
  return <OffPlumb home={`/${lang}`} />;
}
