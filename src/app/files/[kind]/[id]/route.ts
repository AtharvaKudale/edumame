import { NextResponse, type NextRequest } from "next/server";

import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const LINK_SECONDS = 60;

type StoredFile = { bucket: string; path: string; name: string };
type Client = Awaited<ReturnType<typeof createClient>>;

/** Finds a stored file as the user, so RLS decides whether it exists for them. */
const LOADERS: Record<string, (supabase: Client, id: string) => Promise<StoredFile | null>> = {
  logo: async (supabase, id) => {
    const { data } = await supabase
      .from("institute_settings")
      .select("logo_path")
      .eq("institute_id", id)
      .maybeSingle();
    return data?.logo_path
      ? { bucket: "institute-assets", path: data.logo_path, name: "logo" }
      : null;
  },
  resource: async (supabase, id) => {
    const { data } = await supabase
      .from("learning_resources")
      .select("storage_path, title")
      .eq("id", id)
      .maybeSingle();
    return data?.storage_path
      ? { bucket: "learning", path: data.storage_path, name: data.title }
      : null;
  },
  submission: async (supabase, id) => {
    const { data } = await supabase
      .from("assignment_submissions")
      .select("storage_path, file_name")
      .eq("id", id)
      .maybeSingle();
    return data?.storage_path
      ? { bucket: "submissions", path: data.storage_path, name: data.file_name ?? "submission" }
      : null;
  },
  "student-document": async (supabase, id) => {
    const { data } = await supabase
      .from("student_documents")
      .select("storage_path, title")
      .eq("id", id)
      .maybeSingle();
    return data && { bucket: "student-documents", path: data.storage_path, name: data.title };
  },
};

/** Sends an authorized user to a link that expires after a minute. */
export async function GET(_request: NextRequest, context: RouteContext<"/files/[kind]/[id]">) {
  const { kind, id } = await context.params;
  const load = Object.hasOwn(LOADERS, kind) ? LOADERS[kind] : undefined;
  if (!load || !isUuid(id)) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const file = await load(supabase, id);
  if (!file) return new NextResponse("Not found", { status: 404 });

  // A download, not an inline view, so an uploaded file never runs as a page.
  const { data, error } = await supabase.storage
    .from(file.bucket)
    .createSignedUrl(file.path, LINK_SECONDS, { download: file.name });
  if (error) return new NextResponse("Not found", { status: 404 });
  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set("Cache-Control", "private, no-store");
  return response;
}
