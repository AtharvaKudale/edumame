import { AppSidebar, type SidebarInstitute } from "@/components/layout/app-sidebar";
import {
  NotificationCenter,
  type NotificationCenterProps,
} from "@/components/layout/notification-center";
import { CommandPalette } from "@/components/layout/command-palette";
import { HelpPanel } from "@/components/layout/help-panel";
import { PageBreadcrumbs, type Crumb } from "@/components/layout/page-breadcrumbs";
import { PathBreadcrumbs } from "@/components/layout/path-breadcrumbs";
import { HideOnFocusPage, PhoneBar } from "@/components/layout/phone-bar";
import { UserMenu, type ShellUser } from "@/components/layout/user-menu";
import { Separator } from "@/components/ui/separator";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";

type AppShellProps = {
  user: ShellUser;
  /** Shown at the top of the menu. Left out, the product name stands there. */
  institute?: SidebarInstitute;
  /** Left out, the breadcrumbs follow the address. */
  crumbs?: readonly Crumb[];
  children: React.ReactNode;
  signOutAction?: () => Promise<void>;
  notifications?: NotificationCenterProps;
  /** Taken from the sidebar_state cookie, so the first paint matches. */
  defaultSidebarOpen?: boolean;
};

/** Frame shared by all portals. The user's roles decide the navigation. */
export function AppShell({
  user,
  institute,
  crumbs,
  children,
  signOutAction,
  notifications,
  defaultSidebarOpen = true,
}: AppShellProps) {
  return (
    <SidebarProvider defaultOpen={defaultSidebarOpen}>
      <a
        href="#content"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2 focus:ring-ring"
      >
        Skip to content
      </a>
      <AppSidebar roles={user.roles} institute={institute} />
      <SidebarInset className="min-w-0">
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-1 border-b bg-card px-3 md:px-4">
          <HideOnFocusPage>
            <SidebarTrigger />
            <Separator orientation="vertical" className="mr-2 h-4! self-center!" />
          </HideOnFocusPage>
          <div className="min-w-0 flex-1">
            {crumbs ? <PageBreadcrumbs crumbs={crumbs} /> : <PathBreadcrumbs roles={user.roles} />}
          </div>
          <HideOnFocusPage>
            <CommandPalette roles={user.roles} />
            <HelpPanel roles={user.roles} />
          </HideOnFocusPage>
          <NotificationCenter {...notifications} />
          <UserMenu user={user} signOutAction={signOutAction} />
        </header>
        <div
          id="content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl space-y-6 p-4 pb-24 outline-none md:p-6"
        >
          {children}
        </div>
        <PhoneBar roles={user.roles} />
      </SidebarInset>
    </SidebarProvider>
  );
}
