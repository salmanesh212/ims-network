import { Skeleton } from "@/components/ui/skeleton";

// Mirrors the directory layout (heading, filter column, member cards) so nothing jumps when results arrive.
export default function MembersLoading() {
  return (
    <div className="ims-stack" role="status" aria-label="Loading directory">
      <div className="space-y-2">
        <Skeleton className="h-9 w-64 max-w-full" />
        <Skeleton className="h-4 w-full max-w-xl" />
      </div>
      <div className="ims-filter-layout">
        <Skeleton className="h-24 w-full md:h-96" />
        <div className="ims-card-grid">
          {[0, 1, 2, 3, 4, 5].map((i) => <Skeleton key={i} className="h-44 w-full" />)}
        </div>
      </div>
    </div>
  );
}
