import { Skeleton } from "@/components/ui/skeleton";

// Shown at once for any member page without its own loading screen, so a click
// always gets an immediate response while the page loads.
export default function MemberAreaLoading() {
  return (
    <div className="ims-stack" role="status" aria-label="Loading page">
      <div className="space-y-2">
        <Skeleton className="h-8 w-56 max-w-full" />
        <Skeleton className="h-4 w-80 max-w-full" />
      </div>
      <Skeleton className="h-40 w-full" />
      <Skeleton className="h-56 w-full" />
    </div>
  );
}
