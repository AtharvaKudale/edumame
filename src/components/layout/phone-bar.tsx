"use client";

import { MenuIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import { useSidebar } from "@/components/ui/sidebar";
import { getMenu, isFocusPage, isInside } from "@/config/navigation";
import type { Role } from "@/config/roles";
import { cn } from "@/lib/utils";

const ITEM =
  "flex min-h-14 flex-1 flex-col items-center justify-center gap-1 rounded-lg px-1 text-xs outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset";

/** The four most used pages within reach of the thumb. */
export function PhoneBar({ roles }: { roles: readonly Role[] }) {
  const pathname = usePathname();
  const { setOpenMobile } = useSidebar();
  if (isFocusPage(pathname)) return null;
  return (
    <nav
      aria-label="Quick"
      className="fixed inset-x-0 bottom-0 z-20 flex border-t bg-card px-1 pb-[env(safe-area-inset-bottom)] md:hidden print:hidden"
    >
      {getMenu(roles)
        .daily.slice(0, 4)
        .map(({ href, title, icon: Icon }) => {
          const isActive = isInside(pathname, href);
          return (
            <Link
              key={href}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={cn(
                ITEM,
                isActive ? "font-semibold text-primary" : "text-muted-foreground",
              )}
            >
              <Icon aria-hidden className="size-5" />
              <span className="max-w-full truncate">{title.split(" ")[0]}</span>
            </Link>
          );
        })}
      <button
        type="button"
        className={cn(ITEM, "text-muted-foreground")}
        onClick={() => setOpenMobile(true)}
      >
        <MenuIcon aria-hidden className="size-5" />
        Menu
      </button>
    </nav>
  );
}

/** An exam in progress shows no way to other pages. */
export function HideOnFocusPage({ children }: { children: React.ReactNode }) {
  return isFocusPage(usePathname()) ? null : children;
}
