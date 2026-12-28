"use client";

import { Button } from "@/components/ui/button";

/** Checks "present" for every student of the surrounding form who has no status yet. */
export function MarkAllPresent() {
  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={(event) => {
        const form = event.currentTarget.closest("form");
        form?.querySelectorAll<HTMLInputElement>('input[value="present"]').forEach((input) => {
          const group = form.elements.namedItem(input.name);
          if (group instanceof RadioNodeList && group.value === "") input.checked = true;
        });
      }}
    >
      Mark the rest present
    </Button>
  );
}
