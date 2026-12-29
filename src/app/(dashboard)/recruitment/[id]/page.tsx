import type { Metadata, Route } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";

import type { Field } from "@/components/forms/fields";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { toOptions } from "@/features/admissions/values";
import { saveApplicant } from "@/features/recruitment/actions";
import { APPLICANT_STAGES, RESUME_TYPES } from "@/features/recruitment/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDateTime, isoToZoned } from "@/lib/format";
import { isUuid, likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Applicants" };

export default async function OpeningPage({
  params,
  searchParams,
}: PageProps<"/recruitment/[id]">) {
  const session = await requirePermission("recruitment.manage");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const search = await searchParams;
  const { page, q, from, to, get } = readListParams(search);
  const stage = oneOf(get("stage"), APPLICANT_STAGES);
  const supabase = await createClient();
  let query = supabase
    .from("job_applicants")
    .select("id, full_name, phone, email, stage, interview_at, notes, resume_path", {
      count: "exact",
    })
    .eq("opening_id", id);
  if (stage) query = query.eq("stage", stage);
  if (q) query = query.ilike("full_name", likePattern(q));
  const [{ data: opening }, result] = await Promise.all([
    supabase
      .from("job_openings")
      .select("title, description, status, departments(name), branches(name)")
      .eq("id", id)
      .maybeSingle(),
    query.order("created_at", { ascending: false }).order("id").range(from, to),
  ]);
  if (!opening) notFound();
  const rows = unwrap(result);
  const path = `/recruitment/${id}` as Route;

  const fields = (row?: (typeof rows)[number]): Field[] => [
    { type: "hidden", name: "opening_id", value: id },
    ...(row ? [{ type: "hidden", name: "id", value: row.id } as const] : []),
    {
      type: "text",
      name: "full_name",
      label: "Name",
      required: true,
      defaultValue: row?.full_name,
    },
    { type: "tel", name: "phone", label: "Phone", required: true, defaultValue: row?.phone },
    { type: "email", name: "email", label: "Email", defaultValue: row?.email },
    {
      type: "select",
      name: "stage",
      label: "Stage",
      required: true,
      options: toOptions(APPLICANT_STAGES),
      defaultValue: row?.stage ?? "applied",
    },
    {
      type: "datetime-local",
      name: "interview_at",
      label: "Interview",
      defaultValue: row?.interview_at && isoToZoned(row.interview_at, session.timeZone),
    },
    {
      type: "file",
      name: "resume",
      label: row?.resume_path ? "Replace the resume" : "Resume",
      bucket: "recruitment",
      folder: `${session.instituteId}/${id}`,
      accept: RESUME_TYPES,
      maxMegabytes: 10,
      hint: "PDF or image, up to 10 MB.",
    },
    { type: "textarea", name: "notes", label: "Notes", defaultValue: row?.notes },
  ];

  return (
    <>
      <PageHeader
        title={opening.title}
        description={[opening.departments?.name, opening.branches?.name].filter(Boolean).join(", ")}
        actions={
          <>
            <StatusBadge status={opening.status} />
            <FormDialog
              trigger="Add applicant"
              title="Add an applicant"
              action={saveApplicant}
              fields={fields()}
            />
          </>
        }
      />
      {opening.description && (
        <p className="max-w-prose text-sm whitespace-pre-line">{opening.description}</p>
      )}
      <ListToolbar
        action={path}
        search={{ value: q, label: "Search name" }}
        filters={[
          {
            type: "select",
            name: "stage",
            label: "Stage",
            value: stage,
            options: toOptions(APPLICANT_STAGES),
          },
        ]}
      />
      <DataTable
        caption="Applicants"
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No applicants found" />}
        columns={[
          { id: "name", header: "Name", cell: (row) => row.full_name },
          { id: "phone", header: "Phone", cell: (row) => row.phone },
          { id: "email", header: "Email", cell: (row) => row.email ?? "–" },
          { id: "stage", header: "Stage", cell: (row) => <StatusBadge status={row.stage} /> },
          {
            id: "interview",
            header: "Interview",
            cell: (row) => formatDateTime(row.interview_at, session.timeZone),
          },
          {
            id: "resume",
            header: "Resume",
            cell: (row) =>
              row.resume_path ? (
                <a href={`/files/resume/${row.id}`} className="text-primary hover:underline">
                  Download
                </a>
              ) : (
                "–"
              ),
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <div className="flex items-center justify-end gap-3">
                {row.stage === "hired" && (
                  <Link href="/users" className="text-sm text-primary hover:underline">
                    Invite as staff
                  </Link>
                )}
                <FormDialog
                  trigger="Edit"
                  size="sm"
                  variant="outline"
                  title={row.full_name}
                  action={saveApplicant}
                  fields={fields(row)}
                />
              </div>
            ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref(path, search)}
      />
    </>
  );
}
