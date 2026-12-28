// Adds a logo, documents, lesson files and handed-in files to the test institute, signed in as its own people.
// Usage: node supabase/test-data/files.mjs   (needs API_URL, API_KEY and TEST_PASSWORD in the environment)
import { randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";

const { API_URL, API_KEY, TEST_PASSWORD } = process.env;

function pdf(title, lines) {
  const text = [title, "", ...lines]
    .map((line) => `(${line.replace(/[()\\]/g, "\\$&")}) Tj T*`)
    .join("\n");
  const stream = `BT /F1 16 Tf 60 780 Td 24 TL\n${text}\nET`;
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let body = "%PDF-1.4\n";
  const offsets = objects.map((object, index) => {
    const at = body.length;
    body += `${index + 1} 0 obj\n${object}\nendobj\n`;
    return `${String(at).padStart(10, "0")} 00000 n \n`;
  });
  const start = body.length;
  body += `xref\n0 6\n0000000000 65535 f \n${offsets.join("")}trailer << /Size 6 /Root 1 0 R >>\nstartxref\n${start}\n%%EOF`;
  return Buffer.from(body, "latin1");
}

function check({ data, error }) {
  if (error) throw new Error(`${error.message} ${error.details ?? ""}`);
  return data;
}

async function signIn(name) {
  const db = createClient(API_URL, API_KEY, { auth: { persistSession: false } });
  check(
    await db.auth.signInWithPassword({ email: `${name}@edumame.test`, password: TEST_PASSWORD }),
  );
  const context = check(await db.rpc("get_my_context"));
  return { db, institute: context.memberships[0].institute_id };
}

const upload = async (db, bucket, path, body, contentType) =>
  check(await db.storage.from(bucket).upload(path, body, { contentType }));

const { db: admin, institute } = await signIn("admin1");
const logo = await sharp(
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><rect width="256" height="256" rx="48" fill="#0f766e"/>
  <path d="M128 60 220 104 128 148 36 104Z M72 134v40c30 26 82 26 112 0v-40l-56 27Z" fill="#fff"/></svg>`),
)
  .png()
  .toBuffer();
const logoPath = `${institute}/logo/${randomUUID()}`;
await upload(admin, "institute-assets", logoPath, logo, "image/png");
check(
  await admin
    .from("institute_settings")
    .update({ logo_path: logoPath })
    .eq("institute_id", institute)
    .select()
    .single(),
);

const students = check(
  await admin.from("students").select("id, full_name").order("admission_no").limit(5),
);
for (const [index, student] of students.entries()) {
  for (const [kind, title] of [
    ["marksheet", "Marksheet of class 10"],
    ["birth_certificate", "Birth certificate"],
  ]) {
    const path = `${institute}/${student.id}/${randomUUID()}`;
    const file = pdf("SAMPLE - not a real document", [title, student.full_name]);
    await upload(admin, "student-documents", path, file, "application/pdf");
    const row = check(
      await admin
        .from("student_documents")
        .insert({
          institute_id: institute,
          student_id: student.id,
          kind,
          title,
          storage_path: path,
          mime_type: "application/pdf",
          size_bytes: file.length,
        })
        .select("id")
        .single(),
    );
    if (index < 3) check(await admin.rpc("verify_student_document", { p_document_id: row.id }));
  }
}

const video = await readFile(new URL("../../tests/e2e/fixtures/lesson.webm", import.meta.url));
for (const name of ["teacher1", "teacher2", "teacher3", "teacher4", "teacher5"]) {
  const { db } = await signIn(name);
  const lessons = check(
    await db.from("lessons").select("id, title").eq("position", 3).eq("status", "published"),
  );
  for (const lesson of lessons) {
    for (const [title, body, type] of [
      [
        "Notes as PDF",
        pdf(lesson.title, ["These are test notes.", "Read them before the next class."]),
        "application/pdf",
      ],
      ["Recording", video, "video/webm"],
    ]) {
      const path = `${institute}/${lesson.id}/${randomUUID()}`;
      await upload(db, "learning", path, body, type);
      check(
        await db
          .from("learning_resources")
          .insert({
            institute_id: institute,
            lesson_id: lesson.id,
            kind: "file",
            title,
            storage_path: path,
            mime_type: type,
          }),
      );
    }
  }
  const projects = check(
    await db.from("assignments").select("id, title").like("title", "%project"),
  );
  for (const project of projects) {
    const path = `${institute}/${project.id}/${randomUUID()}`;
    await upload(
      db,
      "learning",
      path,
      pdf(project.title, ["Choose one topic and write two pages."]),
      "application/pdf",
    );
    check(
      await db
        .from("assignment_attachments")
        .insert({
          institute_id: institute,
          assignment_id: project.id,
          title: "Project sheet",
          storage_path: path,
        }),
    );
  }
}

for (const name of ["student1", "student16", "student28", "student41"]) {
  const { db } = await signIn(name);
  const enrollment = check(
    await db.from("enrollments").select("id").eq("status", "active").single(),
  );
  const [project] = check(
    await db.from("assignments").select("id, title").like("title", "%project").order("title"),
  );
  const path = `${institute}/${project.id}/${enrollment.id}/${randomUUID()}`;
  await upload(
    db,
    "submissions",
    path,
    pdf(`My ${project.title}`, ["This is a test file."]),
    "application/pdf",
  );
  check(
    await db.rpc("submit_assignment", {
      p_assignment_id: project.id,
      p_body: "My project is in the file.",
      p_storage_path: path,
      p_file_name: "project.pdf",
    }),
  );
}
console.log("Files added.");
