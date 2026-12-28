"use client";

import { useTransition } from "react";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";
import { IDLE, type FormAction } from "@/lib/actions/state";

type ActionButtonProps = {
  action: FormAction;
  /** Sent to the action as form fields. */
  values: Record<string, string>;
  label: string;
  /** Asks first. Use it for steps that are hard to undo. */
  confirm?: { title: string; description: string };
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
};

export function ActionButton({
  action,
  values,
  label,
  confirm,
  variant = "outline",
  size = "sm",
}: ActionButtonProps) {
  const [isPending, startTransition] = useTransition();

  const run = () =>
    startTransition(async () => {
      const formData = new FormData();
      for (const [name, value] of Object.entries(values)) formData.set(name, value);
      const result = await action(IDLE, formData);
      if (result.status === "error") toast.error(result.message);
      else if (result.message) toast.success(result.message);
    });

  if (!confirm) {
    return (
      <Button variant={variant} size={size} disabled={isPending} onClick={run}>
        {label}
      </Button>
    );
  }
  return (
    <ConfirmDialog
      trigger={
        <Button variant={variant} size={size} disabled={isPending}>
          {label}
        </Button>
      }
      title={confirm.title}
      description={confirm.description}
      confirmLabel={label}
      onConfirm={run}
      isDestructive={variant === "destructive"}
    />
  );
}
