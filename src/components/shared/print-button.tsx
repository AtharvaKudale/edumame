"use client";

import { useRouter } from "next/navigation";

import { Button } from "@/components/ui/button";

export function PrintButton() {
  const router = useRouter();
  return (
    <div className="flex justify-between print:hidden">
      <Button variant="secondary" onClick={() => router.back()}>
        Back
      </Button>
      <Button onClick={() => window.print()}>Print or save as PDF</Button>
    </div>
  );
}
