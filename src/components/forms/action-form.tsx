"use client";

import { startTransition, useActionState, useEffect, useEffectEvent, useRef } from "react";
import { toast } from "sonner";

import { FormField, type Field } from "@/components/forms/fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { IDLE, type FormAction } from "@/lib/actions/state";
import { cn } from "@/lib/utils";

type ActionFormProps = {
  action: FormAction;
  fields: readonly Field[];
  submitLabel: string;
  onSuccess?: () => void;
  /** Clears the form after success, for adding several records in a row. */
  resetOnSuccess?: boolean;
  columns?: 1 | 2;
  children?: React.ReactNode;
};

export function ActionForm({
  action,
  fields,
  submitLabel,
  onSuccess,
  resetOnSuccess = false,
  columns = 2,
  children,
}: ActionFormProps) {
  const [state, dispatch, isPending] = useActionState(action, IDLE);
  const formRef = useRef<HTMLFormElement>(null);

  const finish = useEffectEvent(() => {
    if (state.message) toast.success(state.message);
    if (resetOnSuccess) formRef.current?.reset();
    onSuccess?.();
  });
  useEffect(() => {
    if (state.status === "success") finish();
  }, [state]);

  return (
    <form
      ref={formRef}
      // Dispatching here keeps the typed values when the server refuses them.
      // The action prop would reset the form after every submission.
      onSubmit={(event) => {
        event.preventDefault();
        const formData = new FormData(event.currentTarget);
        startTransition(() => dispatch(formData));
      }}
      className="space-y-4"
    >
      {state.status === "error" && state.message && (
        <Alert variant="destructive">
          <AlertDescription>{state.message}</AlertDescription>
        </Alert>
      )}
      <div className={cn("grid gap-4", columns === 2 && "sm:grid-cols-2")}>
        {fields.map((field) => (
          <FormField key={field.name} field={field} error={state.fieldErrors?.[field.name]} />
        ))}
      </div>
      {children}
      <div className="flex justify-end">
        <Button type="submit" disabled={isPending}>
          {isPending ? "Saving…" : submitLabel}
        </Button>
      </div>
    </form>
  );
}
