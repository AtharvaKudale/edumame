import { EmptyState } from "@/components/shared/empty-state";

export default function DashboardNotFound() {
  return (
    <>
      <h1 className="sr-only">Page not found</h1>
      <EmptyState
        title="Page not found"
        description="The page does not exist, or you do not have access to it."
      />
    </>
  );
}
