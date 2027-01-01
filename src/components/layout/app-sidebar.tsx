"use client";

import { ChevronDownIcon, GraduationCapIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Collapsible } from "radix-ui";

import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarRail,
} from "@/components/ui/sidebar";
import { getMenu, isFocusPage, isInside, type NavGroup, type NavItem } from "@/config/navigation";
import type { Role } from "@/config/roles";
import { siteConfig } from "@/config/site";

function NavigationItem({ item, pathname }: { item: NavItem; pathname: string }) {
  const { title, icon: Icon, href } = item;
  const isActive = isInside(pathname, href);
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

/** Pages of other days. Closed, except for the group of the page that is open. */
function MoreGroup({ group, pathname }: { group: NavGroup; pathname: string }) {
  const hasCurrent = group.items.some(({ href }) => isInside(pathname, href));
  // The key gives the group its state again when the person moves into it or out of it.
  return (
    <Collapsible.Root key={String(hasCurrent)} defaultOpen={hasCurrent}>
      <Collapsible.Trigger className="group flex h-9 w-full items-center justify-between gap-2 rounded-lg px-2 text-sm text-muted-foreground outline-none hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring">
        {group.title}
        <ChevronDownIcon
          aria-hidden
          className="size-4 transition-transform group-data-[state=open]:rotate-180"
        />
      </Collapsible.Trigger>
      <Collapsible.Content>
        <SidebarMenu className="pb-2">
          {group.items.map((item) => (
            <NavigationItem key={item.href} item={item} pathname={pathname} />
          ))}
        </SidebarMenu>
      </Collapsible.Content>
    </Collapsible.Root>
  );
}

export type SidebarInstitute = { name: string; logo?: string };

type AppSidebarProps = { roles: readonly Role[]; institute?: SidebarInstitute };

export function AppSidebar({ roles, institute }: AppSidebarProps) {
  const pathname = usePathname();
  const { daily, more } = getMenu(roles);
  if (isFocusPage(pathname)) return null;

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
          <SidebarGroup>
            <SidebarGroupContent>
              <SidebarMenu>
                {daily.map((item) => (
                  <NavigationItem key={item.href} item={item} pathname={pathname} />
                ))}
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          {more.length > 0 && (
            <SidebarGroup className="border-t group-data-[collapsible=icon]:hidden">
              <SidebarGroupLabel>More</SidebarGroupLabel>
              <SidebarGroupContent>
                {more.map((group) => (
                  <MoreGroup key={group.title} group={group} pathname={pathname} />
                ))}
              </SidebarGroupContent>
            </SidebarGroup>
          )}
        </nav>
      </SidebarContent>
      <SidebarRail />
    </Sidebar>
  );
}
