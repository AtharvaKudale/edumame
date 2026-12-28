"use client";

import { useEffect } from "react";

import { ErrorState } from "@/components/shared/error-state";

export default function ErrorPage({ error, retry }: { error: unknown; retry: () => void }) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="mx-auto flex min-h-svh max-w-lg items-center p-6">
      <ErrorState onRetry={retry} />
    </main>
  );
}
