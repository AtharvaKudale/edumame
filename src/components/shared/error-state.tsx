"use client";

import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";

type ErrorStateProps = { title?: string; description?: string; onRetry?: () => void };

/** Shows a safe message. Never pass a raw database or server error into it. */
export function ErrorState({
  title = "Something went wrong",
  description = "Try again. Contact your administrator if it keeps happening.",
  onRetry,
}: ErrorStateProps) {
  return (
    <Alert variant="destructive">
      <CircleAlertIcon aria-hidden />
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>
        <p>{description}</p>
        {onRetry && (
          <Button variant="outline" size="sm" className="mt-2" onClick={onRetry}>
            Try again
          </Button>
        )}
      </AlertDescription>
    </Alert>
  );
}
