import { createClient } from "npm:@supabase/supabase-js@2.121.0";

// Invites a person by email. The database decides whether the caller may do so;
// the secret key is used only to create the Auth user and to record the result.

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });

type Failure = { message: string; details?: string | null };
const refuse = (error: Failure) =>
  json(400, { code: error.message, detail: error.details ?? null });

Deno.serve(async (request) => {
  if (request.method !== "POST") return json(405, { code: "invalid_input" });
  const authorization = request.headers.get("Authorization");
  if (!authorization) return json(401, { code: "not_permitted" });

  let input: Record<string, unknown>;
  try {
    input = await request.json();
  } catch {
    return json(400, { code: "invalid_input" });
  }

  const url = Deno.env.get("SUPABASE_URL")!;
  const caller = createClient(url, Deno.env.get("SUPABASE_ANON_KEY")!, {
    global: { headers: { Authorization: authorization } },
    auth: { persistSession: false },
  });
  const { data: user, error: userError } = await caller.auth.getUser(
    authorization.replace(/^Bearer /i, ""),
  );
  if (userError || !user.user) return json(401, { code: "not_permitted" });

  const { data: plan, error: planError } = await caller.rpc("prepare_invitation", {
    p_institute_id: input.institute_id,
    p_kind: input.kind,
    p_target_id: input.target_id ?? null,
    p_email: input.email ?? null,
    p_full_name: input.full_name ?? null,
    p_role_keys: input.role_keys ?? null,
  });
  if (planError) return refuse(planError);

  const admin = createClient(url, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, {
    auth: { persistSession: false },
  });
  let userId: string | null = plan.user_id;
  const isNew = !userId;
  if (!userId) {
    const { data, error } = await admin.auth.admin.inviteUserByEmail(plan.email, {
      data: { full_name: plan.full_name },
    });
    if (error) {
      console.error("invite failed", error.code);
      return json(502, { code: "invite_failed" });
    }
    userId = data.user.id;
  }

  const { error } = await admin.rpc("complete_invitation", {
    p_institute_id: input.institute_id,
    p_kind: input.kind,
    p_target_id: input.target_id ?? null,
    p_user_id: userId,
    p_role_keys: plan.role_keys,
    p_actor_id: user.user.id,
  });
  if (error) return refuse(error);
  return json(200, { invited: isNew });
});
