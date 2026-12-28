import type { Role } from "@/config/roles";

import { ROLE_PERMISSIONS, type Permission, type Scope } from "./catalogue";

export type { Permission, Scope } from "./catalogue";

/** Every scope the roles grant for a permission. A user can hold several roles. */
export function getScopes(roles: readonly Role[], permission: Permission): Scope[] {
  const scopes = roles.flatMap((role) => ROLE_PERMISSIONS[role][permission] ?? []);
  return [...new Set(scopes)];
}

/**
 * Decides what the interface offers. It is not a security boundary: RLS and the
 * database functions make the binding check.
 */
export const can = (roles: readonly Role[], permission: Permission): boolean =>
  getScopes(roles, permission).length > 0;
