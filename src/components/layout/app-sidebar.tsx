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

export type SidebarInstitute = { name: string; logo?: string };

type AppSidebarProps = { roles: readonly Role[]; institute?: SidebarInstitute };

export function AppSidebar({ roles, institute }: AppSidebarProps) {
  const pathname = usePathname();

  return (
    <Sidebar collapsible="icon">
      <SidebarHeader>
        <div className="flex h-10 items-center gap-2 overflow-hidden px-1">
          {institute?.logo ? (
            // eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect
            <img
              src={institute.logo}
              alt=""
              className="size-6 shrink-0 rounded-md bg-white object-contain"
            />
          ) : (
            <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <GraduationCapIcon className="size-4" aria-hidden />
            </span>
          )}
          <span className="min-w-0 leading-tight group-data-[collapsible=icon]:hidden">
            <span className="block truncate font-semibold" title={institute?.name}>
              {institute?.name ?? siteConfig.name}
            </span>
            {institute && (
              <span className="block text-xs text-muted-foreground">{siteConfig.name}</span>
            )}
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
