"use client";

import { CircleHelpIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { getNavigation, isInside } from "@/config/navigation";
import { ROLE_LABELS, type Role } from "@/config/roles";
import { WORKFLOWS } from "@/config/workflows";

/** What this page is for, and the steps of each task of the role, in order. */
export function HelpPanel({ roles }: { roles: readonly Role[] }) {
  const [isOpen, setIsOpen] = useState(false);
  const pathname = usePathname();
  const page = getNavigation(roles)
    .flatMap((group) => group.items)
    .find(({ href }) => isInside(pathname, href));
  const close = () => setIsOpen(false);

  return (
    <Sheet open={isOpen} onOpenChange={setIsOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" className="max-sm:w-10 max-sm:px-0" aria-label="Help">
          <CircleHelpIcon aria-hidden />
          <span className="max-sm:hidden">Help</span>
        </Button>
      </SheetTrigger>
      <SheetContent className="overflow-y-auto data-[side=right]:w-full">
        <SheetHeader>
          <SheetTitle>How it works</SheetTitle>
          <SheetDescription>
            Follow the steps from top to bottom. Each opens its page.
          </SheetDescription>
        </SheetHeader>
        <div className="space-y-6 px-4 pb-6">
          {page && (
            <div className="rounded-lg bg-accent p-3 text-accent-foreground">
              <p className="font-semibold">You are on: {page.title}</p>
              <p>{page.about}</p>
            </div>
          )}
          {roles.map((role) => (
            <div key={role} className="space-y-5">
              {roles.length > 1 && (
                <h3 className="font-semibold">As {ROLE_LABELS[role].toLowerCase()}</h3>
              )}
              {WORKFLOWS[role].map((flow) => (
                <section key={flow.title} className="space-y-2">
                  <h4 className="font-semibold">{flow.title}</h4>
                  <ol className="space-y-1">
                    {flow.steps.map(({ text, href }, index) => (
                      <li key={text}>
                        <Link
                          href={href}
                          onClick={close}
                          className="flex items-center gap-3 rounded-lg p-2 outline-none hover:bg-muted focus-visible:ring-2 focus-visible:ring-ring"
                        >
                          <span
                            aria-hidden
                            className="flex size-6 shrink-0 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-foreground"
                          >
                            {index + 1}
                          </span>
                          {text}
                        </Link>
                      </li>
                    ))}
                  </ol>
                </section>
              ))}
            </div>
          ))}
          <p className="border-t pt-4 text-muted-foreground">
            Still stuck?{" "}
            <Link href="/helpdesk" onClick={close} className="text-primary underline">
              Ask the office
            </Link>
            .
          </p>
        </div>
      </SheetContent>
    </Sheet>
  );
}
