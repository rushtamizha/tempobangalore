import { Skeleton } from "@/components/ui/misc";
export default function Loading() {
  return (
    <div className="container-x max-w-5xl py-10" aria-busy="true" aria-label="Loading">
      <Skeleton className="mb-8 h-12 w-full" /><Skeleton className="mb-3 h-9 w-64" /><Skeleton className="mb-8 h-5 w-96 max-w-full" />
      <div className="grid gap-6 lg:grid-cols-[1fr_320px]"><Skeleton className="h-80" /><Skeleton className="h-80" /></div>
    </div>
  );
}
