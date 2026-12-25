import { Spinner } from "@/components/ui/spinner";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export default async function Loading() {
  const locale = await getRequestLocale();
  return (
    <div className="flex min-h-dvh items-center justify-center bg-sidebar" role="status" aria-label={translate(locale, "public.onboarding.opening")}>
      <Spinner className="size-5 text-muted-foreground" />
    </div>
  );
}
