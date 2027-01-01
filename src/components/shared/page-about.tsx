"use client";

import { usePathname } from "next/navigation";

import { aboutPage } from "@/config/navigation";

/** One plain sentence about a page of the menu. Other pages show nothing. */
export function PageAbout() {
  const about = aboutPage(usePathname());
  return about ? <p className="max-w-prose text-sm text-muted-foreground">{about}</p> : null;
}
