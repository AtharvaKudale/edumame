import { NextResponse, type NextRequest } from "next/server";

import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

const LINK_SECONDS = 60;
// A player asks for more of the same link while the video runs.
const VIDEO_LINK_SECONDS = 4 * 3600;

type StoredFile = { bucket: string; path: string; name: string; type?: string | null };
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
      .select("storage_path, title, mime_type")
      .eq("id", id)
      .maybeSingle();
    return data?.storage_path
      ? { bucket: "learning", path: data.storage_path, name: data.title, type: data.mime_type }
      : null;
  },
  attachment: async (supabase, id) => {
    const { data } = await supabase
      .from("assignment_attachments")
      .select("storage_path, title")
      .eq("id", id)
      .maybeSingle();
    return data && { bucket: "learning", path: data.storage_path, name: data.title };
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
  question: async (supabase, id) => {
    const { data } = await supabase.rpc("question_image", { p_question_id: id });
    return data ? { bucket: "questions", path: data, name: "question" } : null;
  },
  "exam-answer": async (supabase, id) => {
    const { data } = await supabase.rpc("exam_answer_file", { p_answer_id: id }).maybeSingle();
    return data && { bucket: "exam-answers", path: data.path, name: "answer", type: data.type };
  },
  topic: async (supabase, id) => {
    const { data } = await supabase
      .from("discussion_topics")
      .select("storage_path")
      .eq("id", id)
      .maybeSingle();
    return data?.storage_path
      ? { bucket: "discussions", path: data.storage_path, name: "attachment" }
      : null;
  },
  reply: async (supabase, id) => {
    const { data } = await supabase
      .from("discussion_replies")
      .select("storage_path")
      .eq("id", id)
      .maybeSingle();
    return data?.storage_path
      ? { bucket: "discussions", path: data.storage_path, name: "attachment" }
      : null;
  },
  resume: async (supabase, id) => {
    const { data } = await supabase
      .from("job_applicants")
      .select("resume_path, full_name")
      .eq("id", id)
      .maybeSingle();
    return data?.resume_path
      ? { bucket: "recruitment", path: data.resume_path, name: `Resume ${data.full_name}` }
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
export async function GET(request: NextRequest, context: RouteContext<"/files/[kind]/[id]">) {
  const { kind, id } = await context.params;
  const load = Object.hasOwn(LOADERS, kind) ? LOADERS[kind] : undefined;
  if (!load || !isUuid(id)) return new NextResponse("Not found", { status: 404 });

  const supabase = await createClient();
  const file = await load(supabase, id);
  if (!file) return new NextResponse("Not found", { status: 404 });

  // Everything is a download, so an uploaded file never runs as a page. Only a
  // video may play inside the lesson.
  const isPlaying = request.nextUrl.searchParams.has("play") && file.type?.startsWith("video/");
  const { data, error } = await supabase.storage
    .from(file.bucket)
    .createSignedUrl(
      file.path,
      isPlaying ? VIDEO_LINK_SECONDS : LINK_SECONDS,
      isPlaying ? undefined : { download: file.name },
    );
  if (error) return new NextResponse("Not found", { status: 404 });
  const response = NextResponse.redirect(data.signedUrl);
  response.headers.set(
    "Cache-Control",
    kind === "logo" ? "private, max-age=45" : "private, no-store",
  );
  return response;
}
