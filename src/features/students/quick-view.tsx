"use client";

import { EyeIcon, PhoneIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { getStudentGlance, type StudentGlance } from "@/features/students/glance-action";
import { humanize } from "@/lib/format";

type QuickViewProps = { id: string; name: string; admissionNo: string; batches: string };

/** The contacts and dues of a student, without leaving the list. */
export function StudentQuickView({ id, name, admissionNo, batches }: QuickViewProps) {
  const [glance, setGlance] = useState<StudentGlance | "loading" | "failed">("loading");

  async function load() {
    setGlance("loading");
    setGlance((await getStudentGlance(id).catch(() => null)) ?? "failed");
  }

  return (
    <Sheet onOpenChange={(isOpen) => isOpen && void load()}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" aria-label={`Quick view of ${name}`}>
          <EyeIcon aria-hidden />
          Quick view
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full">
        <SheetHeader>
          <SheetTitle>{name}</SheetTitle>
          <SheetDescription>
            {admissionNo}, {batches || "in no batch"}
          </SheetDescription>
        </SheetHeader>
        <div className="flex-1 space-y-5 px-4" aria-live="polite">
          {glance === "loading" ? (
            <div className="space-y-3">
              <span className="sr-only">Loading</span>
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : glance === "failed" ? (
            <div className="space-y-3">
              <p>The details could not be loaded. Check your connection.</p>
              <Button variant="outline" onClick={() => void load()}>
                Try again
              </Button>
            </div>
          ) : (
            <>
              {glance.due !== undefined && (
                <Fact label="Fees to pay">
                  <span className="text-xl font-semibold tabular-nums">{glance.due}</span>
                </Fact>
              )}
              <Fact label="Student">
                <Phone number={glance.phone} />
                {glance.email && <p className="break-all">{glance.email}</p>}
              </Fact>
              {glance.guardians?.map((guardian) => (
                <Fact key={guardian.id} label={humanize(guardian.relationship)}>
                  <p className="font-medium">{guardian.name}</p>
                  <Phone number={guardian.phone} />
                </Fact>
              ))}
            </>
          )}
        </div>
        <SheetFooter>
          <Button asChild>
            <Link href={`/students/${id}` as Route}>Open the full record</Link>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <p className="text-xs text-muted-foreground">{label}</p>
    {children}
  </div>
);

const Phone = ({ number }: { number: string | null }) =>
  number ? (
    <a
      href={`tel:${number}`}
      className="inline-flex items-center gap-2 py-1 text-primary underline-offset-4 hover:underline"
    >
      <PhoneIcon aria-hidden className="size-4" />
      {number}
    </a>
  ) : (
    <p className="text-muted-foreground">No phone number</p>
  );
