import type { Metadata } from "next";
import { LegalPage, type LegalSection, LinkedText } from "@/components/marketing/legal-page";
import { type MessageKey, translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: translate(locale, "public.legal.termsTitle") };
}
export default async function TermsPage() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const bullets = (key: string, count: number) => Array.from({ length: count }, (_, index) => t(`${key}.${index}`));
  const titles = Array.from({ length: 12 }, (_, index) => t(`public.legal.terms.titles.${index}`));
  const sections: LegalSection[] = [
    { id: "service", title: titles[0]!, body: <p>{t("public.legal.terms.p0")}</p> },
    {
      id: "accounts",
      title: titles[1]!,
      body: (
        <ul>
          {bullets("public.legal.terms.p1", 3).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ),
    },
    {
      id: "workspaces",
      title: titles[2]!,
      body: (
        <>
          <p>{t("public.legal.terms.p2a")}</p>
          <p>{t("public.legal.terms.p2b")}</p>
        </>
      ),
    },
    {
      id: "your-data",
      title: titles[3]!,
      body: (
        <>
          <p>
            <LinkedText text={t("public.legal.terms.p3a")} phrase={t("public.legal.privacyTitle")} href="/privacy" />
          </p>
          <p>{t("public.legal.terms.p3b")}</p>
        </>
      ),
    },
    {
      id: "ai",
      title: titles[4]!,
      body: (
        <>
          <p>{t("public.legal.terms.p4a")}</p>
          <p>{t("public.legal.terms.p4b")}</p>
        </>
      ),
    },
    {
      id: "acceptable-use",
      title: titles[5]!,
      body: (
        <ul>
          {bullets("public.legal.terms.p5", 4).map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ),
    },
    {
      id: "plans",
      title: titles[6]!,
      body: (
        <>
          <p>{t("public.legal.terms.p6a")}</p>
          <p>{t("public.legal.terms.p6b")}</p>
          <p>{t("public.legal.terms.p6c")}</p>
        </>
      ),
    },
    { id: "availability", title: titles[7]!, body: <p>{t("public.legal.terms.p7")}</p> },
    {
      id: "liability",
      title: titles[8]!,
      body: (
        <>
          <p>{t("public.legal.terms.p8a")}</p>
          <p>{t("public.legal.terms.p8b")}</p>
        </>
      ),
    },
    { id: "termination", title: titles[9]!, body: <p>{t("public.legal.terms.p9")}</p> },
    { id: "changes", title: titles[10]!, body: <p>{t("public.legal.terms.p10")}</p> },
    {
      id: "contact",
      title: titles[11]!,
      body: (
        <p>
          <LinkedText text={t("public.legal.terms.p11")} phrase={t("public.legal.contactPage")} href="/contact" />
        </p>
      ),
    },
  ];
  return (
    <LegalPage
      title={t("public.legal.termsTitle")}
      updated={t("public.legal.updatedDate")}
      intro={<p>{t("public.legal.termsIntro")}</p>}
      sections={sections}
      locale={locale}
    />
  );
}
