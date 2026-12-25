import { Skeleton } from "@/components/ui/skeleton";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export default async function Loading() {
  const locale = await getRequestLocale();
  return (
    <div className="space-y-5" role="status" aria-busy="true" aria-label={translate(locale, "public.auth.loadingInvitation")}>
      <Skeleton className="size-10 rounded-xl" />
      <div className="space-y-2">
        <Skeleton className="h-5 w-4/5" />
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-2/3" />
      </div>
      <Skeleton className="h-12 w-full rounded-lg" />
      <Skeleton className="h-9 w-full rounded-lg" />
    </div>
  );
}
