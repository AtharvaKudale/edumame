import type { Metadata, Route } from "next";
import Link from "next/link";

import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { toOptions } from "@/features/admissions/values";
import { revokeCertificate } from "@/features/services/actions";
import { CERTIFICATE_KINDS } from "@/features/services/values";
import { requirePermission } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, humanize } from "@/lib/format";
import { likePattern, oneOf, PAGE_SIZE, pageHref, readListParams } from "@/lib/list-params";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Certificates" };

export default async function CertificatesPage({ searchParams }: PageProps<"/certificates">) {
  const session = await requirePermission("certificates.read");
  const canManage = can(session.roles, "certificates.manage");
  const params = await searchParams;
  const { page, q, from, to, get } = readListParams(params);
  const kind = oneOf(get("kind"), CERTIFICATE_KINDS);
  const supabase = await createClient();
  let query = supabase
    .from("certificates")
    .select("id, certificate_no, kind, title, issued_on, revoked_at, students!inner(full_name)", {
      count: "exact",
    });
  if (kind) query = query.eq("kind", kind);
  if (q) query = query.ilike("students.full_name", likePattern(q));
  const result = await query.order("certificate_no", { ascending: false }).range(from, to);

  return (
    <>
      <PageHeader
        title="Certificates"
        actions={
          canManage && (
            <Button asChild>
              <Link href={"/certificates/new" as Route}>Issue certificate</Link>
            </Button>
          )
        }
      />
      {canManage && (
        <ListToolbar
          action="/certificates"
          search={{ value: q, label: "Search student" }}
          filters={[
            {
              type: "select",
              name: "kind",
              label: "Type",
              value: kind,
              options: toOptions(CERTIFICATE_KINDS),
            },
          ]}
        />
      )}
      <DataTable
        caption="Certificates"
        rows={unwrap(result)}
        getRowKey={(row) => row.id}
        emptyState={<EmptyState title="No certificates" />}
        columns={[
          {
            id: "number",
            header: "Number",
            cell: (row) => (
              <Link
                href={`/print/certificate/${row.id}` as Route}
                className="font-medium text-primary hover:underline"
              >
                {row.certificate_no}
              </Link>
            ),
          },
          { id: "student", header: "Student", cell: (row) => row.students.full_name },
          { id: "title", header: "Title", cell: (row) => row.title },
          { id: "kind", header: "Type", cell: (row) => humanize(row.kind) },
          { id: "issued", header: "Issued", cell: (row) => formatDate(row.issued_on) },
          {
            id: "status",
            header: "Status",
            cell: (row) => <StatusBadge status={row.revoked_at ? "revoked" : "valid"} />,
          },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) =>
              canManage &&
              !row.revoked_at && (
                <FormDialog
                  trigger="Revoke"
                  size="sm"
                  variant="outline"
                  title={`Revoke ${row.certificate_no}`}
                  description="The certificate stays in the list, marked revoked."
                  action={revokeCertificate}
                  submitLabel="Revoke"
                  fields={[
                    { type: "hidden", name: "id", value: row.id },
                    { type: "text", name: "reason", label: "Reason", required: true, wide: true },
                  ]}
                />
              ),
          },
        ]}
      />
      <TablePagination
        page={page}
        pageSize={PAGE_SIZE}
        total={result.count ?? 0}
        getHref={pageHref("/certificates", params)}
      />
    </>
  );
}
