import { BookOpen, CreditCard, LifeBuoy, ShieldAlert } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteSection } from "@/components/marketing/site-chrome";
import { SupportForm } from "@/components/marketing/support-form";
import { getRequestLocale } from "@/lib/locale-server";
import { translate, type MessageKey } from "@/lib/i18n";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: translate(locale, "public.contact.title"), description: translate(locale, "public.contact.description") };
}

const TOPICS = [
  { icon: LifeBuoy, title: "Something isn't working", body: "Tell us what you did and what happened; a screenshot helps." },
  { icon: CreditCard, title: "Billing and invoices", body: "Plan changes, invoices, bKash or bank transfer payments." },
  { icon: ShieldAlert, title: "Security or privacy", body: "A suspected account problem, or a request about your data." },
  { icon: BookOpen, title: "How do I…?", body: "Getting started, imports, connections, the API and MCP." },
];

export default async function ContactPage() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  return (
    <SiteSection className="py-14 md:py-20">
      <div className="grid gap-10 lg:grid-cols-[1fr_1.3fr]">
        <div className="space-y-6">
          <div className="space-y-2">
            <h1 className="font-semibold text-3xl tracking-tight">{t("public.contact.heading")}</h1>
            <p className="text-muted-foreground">{t("public.contact.intro")}</p>
          </div>
          <ul className="space-y-4">
            {TOPICS.map((topic, index) => (
              <li key={topic.title} className="flex gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
                  <topic.icon className="size-4.5" aria-hidden />
                </span>
                <div>
                  <p className="font-medium">{t(`public.contact.topics.${index}.title`)}</p>
                  <p className="text-sm text-muted-foreground">{t(`public.contact.topics.${index}.body`)}</p>
                </div>
              </li>
            ))}
          </ul>
          <p className="text-sm text-muted-foreground">
            {t("public.contact.alreadyAccount")}{" "}
            <Link href="/sign-in" className="underline underline-offset-4 hover:text-foreground">
              {t("public.site.signIn")}
            </Link>{" "}
            {t("public.contact.inApp")}
          </p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-6">
          <SupportForm />
        </div>
      </div>
    </SiteSection>
  );
}
