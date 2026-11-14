import { Skeleton } from "@/components/ui/misc";
export default function Loading() {
  return (
    <div className="container-x grid gap-8 py-10 lg:grid-cols-2" aria-busy="true" aria-label="Loading vehicle">
      <Skeleton className="aspect-[4/3] w-full" />
      <div className="space-y-4"><Skeleton className="h-6 w-32" /><Skeleton className="h-10 w-3/4" /><Skeleton className="h-20 w-full" /><Skeleton className="h-40 w-full" /></div>
    </div>
  );
}
