"use client";

import { useState } from "react";

import { ActionForm } from "@/components/forms/action-form";
import type { Field } from "@/components/forms/fields";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { FormAction } from "@/lib/actions/state";

type FormDialogProps = {
  /** Text of the button that opens the dialog. */
  trigger: string;
  title: string;
  description?: string;
  action: FormAction;
  fields: readonly Field[];
  submitLabel?: string;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
};

export function FormDialog({
  trigger,
  title,
  description,
  action,
  fields,
  submitLabel = "Save",
  variant = "default",
  size = "default",
}: FormDialogProps) {
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button type="button" variant={variant} size={size}>
          {trigger}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="max-h-[90svh] overflow-y-auto sm:max-w-lg"
        {...(description ? {} : { "aria-describedby": undefined })}
      >
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          {description && <DialogDescription>{description}</DialogDescription>}
        </DialogHeader>
        <ActionForm
          action={action}
          fields={fields}
          submitLabel={submitLabel}
          onSuccess={() => setIsOpen(false)}
        />
      </DialogContent>
    </Dialog>
  );
}
