import type { Metadata, Route } from "next";
import { cookies } from "next/headers";
import Link from "next/link";
import { notFound } from "next/navigation";

import { AppShell } from "@/components/layout/app-shell";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { ErrorState } from "@/components/shared/error-state";
import { PageHeader } from "@/components/shared/page-header";
import { TablePagination } from "@/components/shared/table-pagination";
import { Button } from "@/components/ui/button";
import { isRole, ROLE_LABELS, ROLES } from "@/config/roles";
import { isLayoutPreviewEnabled } from "@/lib/env";

import { DesignSamples } from "./design-samples";
import { FeedbackSamples } from "./feedback-samples";

export const metadata: Metadata = { title: "Layout preview", robots: { index: false } };

const columns = [
  { id: "name", header: "Name", cell: () => null },
  { id: "status", header: "Status", cell: () => null },
  { id: "amount", header: "Amount", cell: () => null, align: "end" },
] as const;

/** Review aid for the shared layout and components. It reads no data. */
export default async function LayoutPreviewPage({ params }: PageProps<"/preview/[role]">) {
  const { role } = await params;
  if (!isLayoutPreviewEnabled() || !isRole(role)) notFound();

  const isSidebarOpen = (await cookies()).get("sidebar_state")?.value !== "false";

  return (
    <AppShell
      user={{ name: `Preview ${ROLE_LABELS[role]}`, roles: [role] }}
      crumbs={[{ title: "Layout preview" }, { title: ROLE_LABELS[role] }]}
      defaultSidebarOpen={isSidebarOpen}
    >
      <PageHeader
        title={`${ROLE_LABELS[role]} portal`}
        description="The colors and shared parts, without data."
      />
      <nav aria-label="Roles" className="flex flex-wrap gap-2">
        {ROLES.map((option) => (
          <Button key={option} asChild size="sm" variant={option === role ? "default" : "outline"}>
            <Link href={`/preview/${option}`} aria-current={option === role ? "page" : undefined}>
              {ROLE_LABELS[option]}
            </Link>
          </Button>
        ))}
      </nav>
      <DesignSamples />
      <section className="space-y-3">
        <h2 className="font-medium">Empty table</h2>
        <DataTable
          caption="Empty table sample"
          columns={columns}
          rows={[]}
          getRowKey={() => ""}
          emptyState={
            <EmptyState title="No records yet" description="Records appear here once added." />
          }
        />
        <TablePagination
          page={1}
          pageSize={20}
          total={0}
          getHref={() => `/preview/${role}` as Route}
        />
      </section>
      <section className="space-y-3">
        <h2 className="font-medium">Loading table</h2>
        <DataTable
          caption="Loading table sample"
          columns={columns}
          rows={[]}
          getRowKey={() => ""}
          emptyState={null}
          isLoading
        />
      </section>
      <section className="space-y-3">
        <h2 className="font-medium">Errors, confirmation and toasts</h2>
        <ErrorState />
        <FeedbackSamples />
      </section>
    </AppShell>
  );
}
