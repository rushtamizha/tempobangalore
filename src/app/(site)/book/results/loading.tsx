import { Skeleton } from "@/components/ui/misc";

export default function Loading() {
  return (
    <div className="container-x py-8 sm:py-12" aria-busy="true" aria-label="Loading vehicles">
      <Skeleton className="mb-8 h-8 w-full max-w-xl" />
      <Skeleton className="mb-6 h-20 w-full" />
      <div className="grid gap-6 lg:grid-cols-[280px_1fr]">
        <Skeleton className="hidden h-96 lg:block" />
        <div className="space-y-4">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-56 w-full" />)}</div>
      </div>
    </div>
  );
}
