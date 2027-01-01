import { ArrowRightIcon, CircleCheckIcon, ClockIcon, TriangleAlertIcon } from "lucide-react";
import type { Route } from "next";
import Link from "next/link";

import { Section } from "@/components/shared/details";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type AttentionItem = {
  key: string;
  /** A short sentence, such as "3 requests for leave". */
  title: string;
  note?: string;
  /** What the button does, in one or two words. */
  action: string;
  href: Route;
  isLate?: boolean;
};

/** An item for a count, or nothing when there is nothing to do. */
export const attention = (
  count: number | null,
  one: string,
  many: string,
  rest: Omit<AttentionItem, "key" | "title">,
): AttentionItem[] =>
  count ? [{ key: one, title: `${count} ${count === 1 ? one : many}`, ...rest }] : [];

/** What waits for this person, late things first, each with one button. */
export function AttentionPanel({ items }: { items: readonly AttentionItem[] }) {
  const sorted = [...items].sort((a, b) => Number(b.isLate ?? false) - Number(a.isLate ?? false));
  return (
    <Section title="To do now">
      {sorted.length === 0 ? (
        <p className="flex items-center gap-3 text-sm">
          <CircleCheckIcon aria-hidden className="size-5 shrink-0 text-success" />
          All done. Nothing waits for you.
        </p>
      ) : (
        <ul className="-my-3 divide-y">
          {sorted.map(({ key, title, note, action, href, isLate }) => {
            const Icon = isLate ? TriangleAlertIcon : ClockIcon;
            return (
              <li key={key} className="flex items-center gap-3 py-3">
                <span
                  className={cn(
                    "flex size-10 shrink-0 items-center justify-center rounded-lg",
                    isLate ? "bg-error-soft text-error-strong" : "bg-accent text-accent-foreground",
                  )}
                >
                  <Icon aria-hidden className="size-5" />
                </span>
                <span className="min-w-0 flex-1 text-sm">
                  <span className="block font-medium break-words">{title}</span>
                  {(note || isLate) && (
                    <span className="block text-muted-foreground">
                      {[isLate && "Late", note].filter(Boolean).join(": ")}
                    </span>
                  )}
                </span>
                <Button asChild variant="outline">
                  <Link href={href} aria-label={`${action}: ${title}`}>
                    {action}
                    <ArrowRightIcon aria-hidden className="max-sm:hidden" />
                  </Link>
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}
