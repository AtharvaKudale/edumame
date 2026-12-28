"use client";

import { toast } from "sonner";

import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { Button } from "@/components/ui/button";

export function FeedbackSamples() {
  return (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => toast.success("Sample toast")}>
        Show a toast
      </Button>
      <ConfirmDialog
        trigger={<Button variant="outline">Open a confirmation</Button>}
        title="Confirm this sample action?"
        description="Nothing happens when you confirm. This shows the dialog layout."
        confirmLabel="Confirm"
        onConfirm={() => toast("Confirmed")}
      />
    </div>
  );
}
