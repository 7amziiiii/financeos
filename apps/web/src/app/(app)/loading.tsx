import { Skeleton } from "@/components/ui/skeleton";
import { translate } from "@/lib/i18n";
import { getRequestLocale } from "@/lib/locale-server";

export default async function Loading() {
  const label = translate(await getRequestLocale(), "shell.skeleton.loading");
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 md:p-6" role="status" aria-busy="true" aria-label={label}>
      <Skeleton className="h-7 w-48" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {["a", "b", "c", "d"].map((key) => (
          <Skeleton key={key} className="h-[5.5rem] rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-64 rounded-xl" />
      <Skeleton className="h-40 rounded-xl" />
    </div>
  );
}
