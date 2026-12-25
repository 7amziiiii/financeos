import { Compass } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export default async function NotFound() {
  const locale = await getRequestLocale();
  const t = (key: "appUi.errors.notFound.title" | "appUi.errors.notFound.body" | "appUi.errors.notFound.back") => translate(locale, key);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-20 text-center">
      <span className="flex size-10 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <Compass className="size-5" />
      </span>
      <h1 className="text-lg font-semibold">{t("appUi.errors.notFound.title")}</h1>
      <p className="text-sm text-muted-foreground">{t("appUi.errors.notFound.body")}</p>
      <Button size="sm" render={<Link href="/" />}>
        {t("appUi.errors.notFound.back")}
      </Button>
    </div>
  );
}
