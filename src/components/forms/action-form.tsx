"use client";

import { useActionState, useEffect, useEffectEvent, useRef, useState, useTransition } from "react";
import { toast } from "sonner";

import { FormField, type Field } from "@/components/forms/fields";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { IDLE, type ActionState, type FormAction } from "@/lib/actions/state";
import { uploadFiles } from "@/components/forms/upload-files";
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
  const [state, dispatch, isRunning] = useActionState(
    async (previous: ActionState, formData: FormData) => {
      const result = await action(previous, formData);
      // Not in an effect: the new page may no longer hold this form, and the message would be lost.
      if (result?.status === "success" && result.message) toast.success(result.message);
      return result;
    },
    IDLE,
  );
  const [isUploading, startTransition] = useTransition();
  const [uploadErrors, setUploadErrors] = useState<Record<string, string>>({});
  const isPending = isRunning || isUploading;
  const formRef = useRef<HTMLFormElement>(null);

  const finish = useEffectEvent(() => {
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
        startTransition(async () => {
          const errors = await uploadFiles(formData, fields);
          setUploadErrors(errors);
          if (Object.keys(errors).length === 0) startTransition(() => dispatch(formData));
        });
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
          <FormField
            key={field.name}
            field={field}
            error={uploadErrors[field.name] ?? state.fieldErrors?.[field.name]}
          />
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
