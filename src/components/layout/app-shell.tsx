import { AppSidebar, type SidebarInstitute } from "@/components/layout/app-sidebar";
import {
  NotificationCenter,
  type NotificationCenterProps,
} from "@/components/layout/notification-center";
import { PageBreadcrumbs, type Crumb } from "@/components/layout/page-breadcrumbs";
import { PathBreadcrumbs } from "@/components/layout/path-breadcrumbs";
import { ThemeToggle } from "@/components/layout/theme-toggle";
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

/** Frame shared by all six portals. The user's roles decide the navigation. */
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
        <header className="sticky top-0 z-10 flex h-14 shrink-0 items-center gap-2 border-b bg-background/95 px-4">
          <SidebarTrigger />
          <Separator orientation="vertical" className="mr-1 h-4! self-center!" />
          <div className="min-w-0 flex-1">
            {crumbs ? <PageBreadcrumbs crumbs={crumbs} /> : <PathBreadcrumbs roles={user.roles} />}
          </div>
          <NotificationCenter {...notifications} />
          <ThemeToggle />
          <UserMenu user={user} signOutAction={signOutAction} />
        </header>
        <div
          id="content"
          tabIndex={-1}
          className="mx-auto w-full max-w-7xl space-y-6 p-4 outline-none md:p-6"
        >
          {children}
        </div>
      </SidebarInset>
    </SidebarProvider>
  );
}
