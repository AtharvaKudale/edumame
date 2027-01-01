import type { Metadata, Route } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";

import { AuthCard } from "@/components/layout/auth-card";
import { isSupabaseConfigured } from "@/lib/env";
import { unwrap } from "@/lib/errors";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Ask to join" };

export default async function JoinPage() {
  const supabase = isSupabaseConfigured() ? await createClient() : null;
  const institutes = supabase ? unwrap(await supabase.rpc("list_join_institutes")) : [];
  const [first, ...others] = institutes;
  if (first && others.length === 0) redirect(`/join/${first.slug}` as Route);

  return (
    <AuthCard
      title="Ask to join"
      description={
        first
          ? "Choose your institute."
          : "No institute takes requests on this website now. Ask your institute for an invitation."
      }
    >
      {first && (
        <ul className="divide-y rounded-md border">
          {institutes.map(({ slug, name }) => (
            <li key={slug}>
              <Link href={`/join/${slug}` as Route} className="block p-3 text-sm hover:bg-muted">
                {name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Link href="/login" className="text-sm text-primary hover:underline">
        I have an account
      </Link>
    </AuthCard>
  );
}
