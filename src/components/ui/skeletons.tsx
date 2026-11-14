import { Skeleton } from "@/components/ui/misc";

/** Dark header placeholder matching .page-hero so the layout doesn't jump when content arrives. */
export function HeroSkeleton({ form = false }: { form?: boolean }) {
  return (
    <div className="page-hero">
      <div className="container-x pt-12 pb-12 sm:pt-16">
        <div className="h-4 w-40 animate-pulse rounded-full bg-white/10" />
        <div className="mt-5 h-10 w-full max-w-2xl animate-pulse rounded-xl bg-white/10 sm:h-14" />
        <div className="mt-4 h-5 w-full max-w-xl animate-pulse rounded-full bg-white/10" />
        {form && <div className="mt-8 h-36 w-full animate-pulse rounded-[var(--radius-card)] bg-white/10" />}
      </div>
    </div>
  );
}

export function CardGridSkeleton({ count = 6 }: { count?: number }) {
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {Array.from({ length: count }, (_, i) => (
        <div key={i} className="card overflow-hidden">
          <Skeleton className="aspect-[4/3] rounded-none" />
          <div className="space-y-3 p-5">
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-4 w-full" />
            <Skeleton className="h-10 w-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function PageSkeleton({ form, label = "Loading" }: { form?: boolean; label?: string }) {
  return (
    <div aria-busy="true" aria-label={label}>
      <HeroSkeleton form={form} />
      <div className="container-x py-12"><CardGridSkeleton /></div>
    </div>
  );
}

export function TableSkeleton({ rows = 8 }: { rows?: number }) {
  return (
    <div className="space-y-4" aria-busy="true" aria-label="Loading">
      <div className="flex items-center justify-between"><Skeleton className="h-8 w-48" /><Skeleton className="h-10 w-28" /></div>
      <Skeleton className="h-12 w-full" />
      <div className="card divide-y divide-line">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex gap-4 p-4"><Skeleton className="h-4 w-1/4" /><Skeleton className="h-4 w-1/3" /><Skeleton className="h-4 w-1/6" /></div>
        ))}
      </div>
    </div>
  );
}
