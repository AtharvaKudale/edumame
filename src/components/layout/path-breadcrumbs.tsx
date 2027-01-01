"use client";

import { usePathname } from "next/navigation";

import { PageBreadcrumbs, type Crumb } from "@/components/layout/page-breadcrumbs";
import { getNavigation, isInside } from "@/config/navigation";
import type { Role } from "@/config/roles";

export function PathBreadcrumbs({ roles }: { roles: readonly Role[] }) {
  const pathname = usePathname();
  if (pathname === "/profile") return <PageBreadcrumbs crumbs={[{ title: "My profile" }]} />;
  if (pathname === "/dashboard") return <PageBreadcrumbs crumbs={[{ title: "Home" }]} />;
  const crumbs = getNavigation(roles).flatMap((group): Crumb[] => {
    const item = group.items.find(({ href }) => isInside(pathname, href));
    if (!item) return [];
    return pathname === item.href
      ? [{ title: group.title }, { title: item.title }]
      : [{ title: item.title, href: item.href }, { title: "Details" }];
  });
  return <PageBreadcrumbs crumbs={crumbs.slice(0, 2)} />;
}
