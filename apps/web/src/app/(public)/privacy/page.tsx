import type { Metadata } from "next";
import { LabelledText, LegalPage, type LegalSection, LinkedText } from "@/components/marketing/legal-page";
import { type MessageKey, translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: translate(locale, "public.legal.privacyTitle") };
}
export default async function PrivacyPage() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  const items = (key: string) => {
    const count =
      key === "public.legal.privacy.p0"
        ? 5
        : key === "public.legal.privacy.p1"
          ? 4
          : key === "public.legal.privacy.p4"
            ? 4
            : key === "public.legal.privacy.p5"
              ? 4
              : 5;
    return Array.from({ length: count }, (_, index) => t(`${key}.${index}`));
  };
  const titles = Array.from({ length: 10 }, (_, index) => t(`public.legal.privacy.titles.${index}`));
  const sections: LegalSection[] = [
    {
      id: "what",
      title: titles[0]!,
      body: (
        <ul>
          {items("public.legal.privacy.p0").map((item) => (
            <li key={item}>
              <LabelledText text={item} />
            </li>
          ))}
        </ul>
      ),
    },
    {
      id: "why",
      title: titles[1]!,
      body: (
        <ul>
          {items("public.legal.privacy.p1").map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ),
    },
    {
      id: "ai",
      title: titles[2]!,
      body: (
        <>
          <p>{t("public.legal.privacy.p2")}</p>
          <p>{t("public.legal.privacy.p3a")}</p>
        </>
      ),
    },
    {
      id: "sharing",
      title: titles[3]!,
      body: (
        <>
          <p>{t("public.legal.privacy.p4a")}</p>
          <ul>
            {items("public.legal.privacy.p4").map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
        </>
      ),
    },
    {
      id: "security",
      title: titles[4]!,
      body: (
        <ul>
          {items("public.legal.privacy.p5").map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      ),
    },
    { id: "retention", title: titles[5]!, body: <p>{t("public.legal.privacy.p6")}</p> },
    {
      id: "rights",
      title: titles[6]!,
      body: (
        <ul>
          {items("public.legal.privacy.p7").map((item) => (
            <li key={item}>
              <LabelledText text={item} />
            </li>
          ))}
        </ul>
      ),
    },
    { id: "cookies", title: titles[7]!, body: <p>{t("public.legal.privacy.p8")}</p> },
    { id: "changes", title: titles[8]!, body: <p>{t("public.legal.privacy.p9")}</p> },
    {
      id: "contact",
      title: titles[9]!,
      body: (
        <p>
          <LinkedText text={t("public.legal.privacy.p10")} phrase={t("public.legal.contactPage")} href="/contact" />
        </p>
      ),
    },
  ];
  return (
    <LegalPage
      title={t("public.legal.privacyTitle")}
      updated={t("public.legal.updatedDate")}
      intro={<p>{t("public.legal.privacyIntro")}</p>}
      sections={sections}
      locale={locale}
    />
  );
}
