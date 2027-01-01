import { LogOutIcon, UserIcon } from "lucide-react";
import Link from "next/link";

import { ThemeChoice } from "@/components/layout/theme-choice";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ROLE_LABELS, type Role } from "@/config/roles";
import { getInitials } from "@/lib/initials";

export type ShellUser = { name: string; roles: readonly Role[] };

type UserMenuProps = {
  user: ShellUser;
  /** Server Action that ends the session. */
  signOutAction?: () => Promise<void>;
};

export function UserMenu({ user, signOutAction }: UserMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label={`${getInitials(user.name)}, account menu`}
        >
          <Avatar className="size-7">
            <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuLabel>
          <span className="block text-sm font-medium text-foreground">{user.name}</span>
          <span className="block text-xs font-normal text-muted-foreground">
            {user.roles.map((role) => ROLE_LABELS[role]).join(", ")}
          </span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/profile">
            <UserIcon aria-hidden />
            My profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <ThemeChoice />
        <DropdownMenuSeparator />
        <form action={signOutAction}>
          <DropdownMenuItem asChild disabled={!signOutAction}>
            <button type="submit" className="w-full" disabled={!signOutAction}>
              <LogOutIcon aria-hidden />
              Sign out
            </button>
          </DropdownMenuItem>
        </form>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
