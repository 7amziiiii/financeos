import {
  ArrowRight,
  BellRing,
  Bot,
  Briefcase,
  Camera,
  Check,
  Coins,
  FileDown,
  Landmark,
  Lock,
  type LucideIcon,
  PiggyBank,
  Plug,
  ScrollText,
  ShieldCheck,
  Sparkles,
  Users,
} from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { SiteSection } from "@/components/marketing/site-chrome";
import { Button } from "@/components/ui/button";
import { type MessageKey, translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export async function generateMetadata(): Promise<Metadata> {
  const locale = await getRequestLocale();
  return { title: { absolute: translate(locale, "public.welcome.metadataTitle") }, description: translate(locale, "public.welcome.metadataDescription") };
}

const FEATURES: Array<{ icon: LucideIcon; tone: string }> = [
  { icon: Camera, tone: "bg-sky-500/10 text-sky-600 dark:text-sky-400" },
  { icon: Bot, tone: "bg-violet-500/10 text-violet-600 dark:text-violet-400" },
  { icon: BellRing, tone: "bg-amber-500/10 text-amber-600 dark:text-amber-400" },
  { icon: PiggyBank, tone: "bg-emerald-500/10 text-emerald-600 dark:text-emerald-400" },
  { icon: Landmark, tone: "bg-teal-500/10 text-teal-600 dark:text-teal-400" },
  { icon: Briefcase, tone: "bg-rose-500/10 text-rose-600 dark:text-rose-400" },
  { icon: Coins, tone: "bg-orange-500/10 text-orange-600 dark:text-orange-400" },
  { icon: Plug, tone: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400" },
  { icon: Users, tone: "bg-fuchsia-500/10 text-fuchsia-600 dark:text-fuchsia-400" },
];

/** Copy for these lives in the catalogs (public.welcome.*), indexed by position. */
const STEP_COUNT = 4;

const TRUST: LucideIcon[] = [ShieldCheck, Lock, ScrollText, FileDown];

const FAQ_COUNT = 5;

function ProductPreview({ t }: { t: (key: Parameters<typeof translate>[1]) => string }) {
  return (
    <div className="relative mx-auto w-full max-w-md" aria-hidden>
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-violet-500/15 via-sky-500/10 to-emerald-500/15 blur-2xl" />
      <div className="space-y-3 rounded-2xl border border-border bg-card p-4 shadow-lg/5">
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-xl border border-border p-3">
            <p className="text-[11px] text-muted-foreground">{t("public.welcome.cashOnHand")}</p>
            <p className="font-semibold tabular-nums">৳1,24,850.00</p>
          </div>
          <div className="rounded-xl border border-border p-3">
            <p className="text-[11px] text-muted-foreground">{t("public.welcome.spentThisMonth")}</p>
            <p className="font-semibold tabular-nums">৳38,410.00</p>
          </div>
        </div>
        <div className="space-y-2 rounded-xl bg-muted/40 p-3">
          <p dir="auto" className="ms-auto w-fit rounded-2xl rounded-ee-md bg-primary px-3 py-1.5 text-xs text-primary-foreground">
            {t("public.welcome.captureExample")}
          </p>
          <div className="rounded-xl border border-violet-500/30 bg-card p-2.5">
            <p className="flex items-center gap-1.5 text-xs font-medium">
              <Sparkles className="size-3.5 text-violet-500" /> {t("public.welcome.recordExpense")}
              <span className="rounded-full bg-violet-500/10 px-1.5 text-[10px] font-normal text-violet-700 dark:text-violet-300">
                {t("public.welcome.notSaved")}
              </span>
            </p>
            <p className="mt-0.5 text-xs text-muted-foreground tabular-nums">{t("appUi.welcome.previewLine")}</p>
            <div className="mt-2 flex gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-md bg-primary px-2 py-0.5 text-[11px] text-primary-foreground">
                <Check className="size-3" /> {t("public.welcome.confirm")}
              </span>
              <span className="rounded-md px-2 py-0.5 text-[11px] text-muted-foreground">{t("public.welcome.discard")}</span>
            </div>
          </div>
        </div>
        <div className="space-y-1.5">
          {[
            [t("public.welcome.netflix"), "৳1,100.00"],
            [t("public.welcome.internet"), "৳1,500.00"],
          ].map(([label, amount]) => (
            <div key={label} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs">
              <span className="flex items-center gap-1.5">
                <BellRing className="size-3.5 text-amber-500" /> {label}
              </span>
              <span className="tabular-nums text-muted-foreground">{amount}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export default async function WelcomePage() {
  const locale = await getRequestLocale();
  const t = (key: string) => translate(locale, key as MessageKey);
  return (
    <>
      <SiteSection className="grid items-center gap-12 py-16 md:py-24 lg:grid-cols-2">
        <div className="space-y-6">
          <p className="inline-flex items-center gap-1.5 rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
            <Sparkles className="size-3.5 text-violet-500" aria-hidden /> {t("public.welcome.badge")}
          </p>
          <h1 className="font-semibold text-4xl tracking-tight md:text-5xl">{t("public.welcome.headline")}</h1>
          <p className="max-w-xl text-lg text-muted-foreground">{t("public.welcome.intro")}</p>
          <div className="flex flex-wrap gap-3">
            <Button size="lg" render={<Link href="/sign-up" />}>
              {t("public.welcome.startFree")} <ArrowRight className="rtl:rotate-180" aria-hidden />
            </Button>
            <Button size="lg" variant="outline" render={<Link href="/pricing" />}>
              {t("public.welcome.seePricing")}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t("public.welcome.freeNote")}</p>
        </div>
        <ProductPreview t={t} />
      </SiteSection>

      <SiteSection className="py-10">
        <ol className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: STEP_COUNT }, (_, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list that never reorders
            <li key={index} className="rounded-xl border border-border bg-card p-4">
              <p className="text-xs text-muted-foreground tabular-nums">0{index + 1}</p>
              <p className="mt-1 font-semibold">{t(`public.welcome.steps.${index}.title`)}</p>
              <p className="mt-1 text-sm text-muted-foreground">{t(`public.welcome.steps.${index}.body`)}</p>
            </li>
          ))}
        </ol>
      </SiteSection>

      <SiteSection id="features" className="py-16">
        <div className="mb-8 max-w-2xl space-y-2">
          <h2 className="font-semibold text-3xl tracking-tight">{t("public.welcome.featureHeading")}</h2>
          <p className="text-muted-foreground">{t("public.welcome.featureIntro")}</p>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map((feature, index) => (
            // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list that never reorders
            <div key={index} className="rounded-xl border border-border bg-card p-5">
              <span className={`flex size-9 items-center justify-center rounded-lg ${feature.tone}`}>
                <feature.icon className="size-4.5" aria-hidden />
              </span>
              <h3 className="mt-3 font-semibold">{t(`public.welcome.features.${index}.title`)}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{t(`public.welcome.features.${index}.body`)}</p>
            </div>
          ))}
        </div>
      </SiteSection>

      <SiteSection className="py-16">
        <div className="rounded-2xl border border-border bg-sidebar p-6 md:p-10">
          <div className="mb-6 max-w-2xl space-y-2">
            <h2 className="font-semibold text-2xl tracking-tight">{t("public.welcome.trustHeading")}</h2>
            <p className="text-muted-foreground">{t("public.welcome.trustIntro")}</p>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {TRUST.map((Icon, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list that never reorders
              <div key={index} className="space-y-1.5">
                <Icon className="size-5 text-foreground/70" aria-hidden />
                <p className="font-medium">{t(`public.welcome.trust.${index}.title`)}</p>
                <p className="text-sm text-muted-foreground">{t(`public.welcome.trust.${index}.body`)}</p>
              </div>
            ))}
          </div>
        </div>
      </SiteSection>

      <SiteSection className="py-16">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.4fr]">
          <div className="space-y-2">
            <h2 className="font-semibold text-2xl tracking-tight">{t("public.welcome.questions")}</h2>
            <p className="text-muted-foreground">
              {t("public.welcome.somethingElse")}{" "}
              <Link href="/contact" className="underline underline-offset-4 hover:text-foreground">
                {t("public.welcome.writeToUs")}
              </Link>
              .
            </p>
          </div>
          <dl className="divide-y divide-border rounded-xl border border-border bg-card">
            {Array.from({ length: FAQ_COUNT }, (_, index) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: a fixed list that never reorders
              <div key={index} className="p-4">
                <dt className="font-medium">{t(`public.welcome.faq.${index}.q`)}</dt>
                <dd className="mt-1 text-sm text-muted-foreground">{t(`public.welcome.faq.${index}.a`)}</dd>
              </div>
            ))}
          </dl>
        </div>
      </SiteSection>

      <SiteSection className="pb-20">
        <div className="flex flex-col items-start gap-4 rounded-2xl bg-primary p-8 text-primary-foreground md:flex-row md:items-center md:justify-between md:p-10">
          <div>
            <h2 className="font-semibold text-2xl tracking-tight">{t("public.welcome.finalHeading")}</h2>
            <p className="mt-1 text-primary-foreground/75">{t("public.welcome.finalBody")}</p>
          </div>
          <Button size="lg" variant="secondary" render={<Link href="/sign-up" />}>
            {t("public.welcome.createYourAccount")} <ArrowRight className="rtl:rotate-180" aria-hidden />
          </Button>
        </div>
      </SiteSection>
    </>
  );
}
