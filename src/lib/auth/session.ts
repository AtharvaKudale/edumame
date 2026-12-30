import "server-only";

import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { z } from "zod";

import { ROLES } from "@/config/roles";
import { can, type Permission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

const contextSchema = z.object({
  user_id: z.string(),
  full_name: z.string(),
  email: z.string().nullable(),
  memberships: z.array(
    z.object({
      institute_id: z.string(),
      institute_name: z.string(),
      currency: z.string(),
      time_zone: z.string(),
      today: z.string(),
      logo_path: z.string().nullable(),
      roles: z.array(z.enum(ROLES)),
    }),
  ),
});

const loadContext = cache(async () => {
  const supabase = await createClient();
  const { data: auth } = await supabase.auth.getClaims();
  if (!auth?.claims.sub) return null;
  const { data, error } = await supabase.rpc("get_my_context");
  if (error) throw new Error(`Could not load the session: ${error.code}`);
  return contextSchema.nullable().parse(data);
});

/** The signed-in user in their institute. Redirects when there is none. */
export const requireSession = cache(async () => {
  const context = await loadContext();
  if (!context) redirect("/login");
  // Phase 1 has one institute. A chooser is needed once people belong to several.
  const membership = context.memberships.find(({ roles }) => roles.length > 0);
  if (!membership) redirect("/no-access");
  return {
    userId: context.user_id,
    name: context.full_name || context.email || "Account",
    email: context.email,
    roles: membership.roles,
    instituteId: membership.institute_id,
    instituteName: membership.institute_name,
    logoPath: membership.logo_path,
    currency: membership.currency,
    timeZone: membership.time_zone,
    /** Today's date at the institute, as YYYY-MM-DD. */
    today: membership.today,
  };
});

export type Session = Awaited<ReturnType<typeof requireSession>>;

/** What moves over a video while a student or parent watches. Staff see the plain picture. */
export const viewerMark = ({ roles, name, email, userId }: Session) =>
  roles.every((role) => role === "student" || role === "parent")
    ? `${name}, ${email ?? userId.slice(0, 8)}`
    : undefined;

/** For pages: a user without the permission sees "not found". */
export async function requirePermission(...anyOf: Permission[]): Promise<Session> {
  const session = await requireSession();
  if (!anyOf.some((permission) => can(session.roles, permission))) notFound();
  return session;
}

export const getSignedInUser = async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  return data?.claims ?? null;
};
