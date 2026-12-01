import { Skeleton } from "@/components/ui/misc";

/*
 * Public pages have no loading placeholders on purpose: a route-level placeholder makes Next.js send the skeleton
 * inside <main> and the real content in a hidden block swapped in by JavaScript, so crawlers that don't run
 * JavaScript (and AI answer engines) see an empty page. The admin keeps its table placeholder.
 */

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
