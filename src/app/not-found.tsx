import Link from "next/link";

import { EmptyState } from "@/components/shared/empty-state";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="flex min-h-svh items-center justify-center">
      <h1 className="sr-only">Page not found</h1>
      <EmptyState
        title="Page not found"
        description="The page does not exist, or you do not have access to it."
        action={
          <Button asChild variant="outline">
            <Link href="/">Back to home</Link>
          </Button>
        }
      />
    </main>
  );
}
