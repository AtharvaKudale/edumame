"use client";

import { GraduationCapIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuBadge,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { getNavigation, type NavItem } from "@/config/navigation";
import type { Role } from "@/config/roles";
import { siteConfig } from "@/config/site";

function NavigationItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const { title, icon: Icon, href, milestone } = item;

  if (!href) {
    return (
      <SidebarMenuItem>
        <SidebarMenuButton disabled tooltip={`${title} (planned)`}>
          <Icon aria-hidden />
          <span>{title}</span>
        </SidebarMenuButton>
        <SidebarMenuBadge
          className="text-muted-foreground"
          aria-label={`Planned for milestone ${milestone}`}
        >
          M{milestone}
        </SidebarMenuBadge>
      </SidebarMenuItem>
    );
  }

  const isActive = pathname === href || pathname.startsWith(`${href}/`);
  return (
    <SidebarMenuItem>
      <SidebarMenuButton asChild isActive={isActive} tooltip={title}>
        <Link href={href} aria-current={isActive ? "page" : undefined}>
          <Icon aria-hidden />
          <span>{title}</span>
        </Link>
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

export function AppSidebar({ roles }: { roles: readonly Role[] }) {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex h-10 items-center gap-2 overflow-hidden px-1">
          <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
            <GraduationCapIcon className="size-4" aria-hidden />
          </span>
          <span className="font-semibold group-data-[collapsible=icon]:hidden">
            {siteConfig.name}
          </span>
        </div>
      </SidebarHeader>
      <SidebarContent>
        <nav aria-label="Main">
          {getNavigation(roles).map((group) => (
            <SidebarGroup key={group.title}>
              <SidebarGroupLabel>{group.title}</SidebarGroupLabel>
              <SidebarGroupContent>
                <SidebarMenu>
                  {group.items.map((item) => (
                    <NavigationItem key={item.title} item={item} pathname={pathname} />
                  ))}
                </SidebarMenu>
              </SidebarGroupContent>
            </SidebarGroup>
          ))}
        </nav>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
