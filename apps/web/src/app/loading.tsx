import { Skeleton } from "@/components/ui/skeleton";
import { getLocale } from "@/lib/i18n/server";

export default async function Loading() {
  const locale = await getLocale();
  return (
    <div role="status" className="mx-auto max-w-6xl space-y-4 p-6">
      <span className="sr-only">{locale === "th" ? "กำลังโหลด" : "Loading"}</span>
      <Skeleton className="h-10 w-52" />
      <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
        {[0, 1, 2, 3].map((item) => <Skeleton key={item} className="h-48 rounded-lg" />)}
      </div>
    </div>
  );
}
