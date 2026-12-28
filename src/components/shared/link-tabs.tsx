import type { Route } from "next";
import Link from "next/link";

import { cn } from "@/lib/utils";

type LinkTabsProps = {
  label: string;
  current: string;
  tabs: readonly { value: string; label: string; href: Route }[];
};

/** Tabs that are links, so each one has an address and loads only its own data. */
export function LinkTabs({ label, current, tabs }: LinkTabsProps) {
  return (
    <nav aria-label={label} className="flex gap-1 overflow-x-auto border-b">
      {tabs.map((tab) => (
        <Link
          key={tab.value}
          href={tab.href}
          aria-current={tab.value === current ? "page" : undefined}
          className={cn(
            "-mb-px border-b-2 border-transparent px-3 py-2 text-sm whitespace-nowrap text-muted-foreground hover:text-foreground",
            tab.value === current && "border-primary font-medium text-foreground",
          )}
        >
          {tab.label}
        </Link>
      ))}
    </nav>
  );
}
