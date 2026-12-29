import type { Metadata, Route } from "next";
import Link from "next/link";

import { ActionButton } from "@/components/forms/action-button";
import { FormDialog } from "@/components/forms/form-dialog";
import { DataTable } from "@/components/shared/data-table";
import { EmptyState } from "@/components/shared/empty-state";
import { LinkTabs } from "@/components/shared/link-tabs";
import { ListToolbar } from "@/components/shared/list-toolbar";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { toOptions } from "@/features/admissions/values";
import {
  approvePayslip,
  preparePayroll,
  recordPayslipPayment,
  reopenPayslip,
  savePayslip,
  savePayTerms,
} from "@/features/payroll/actions";
import { PAY_METHODS } from "@/features/payroll/values";
import { requirePermission, type Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatDate, formatMoney, formatMonth } from "@/lib/format";
import { oneOf, readListParams } from "@/lib/list-params";
import { recentMonths } from "@/lib/months";
import { can } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Payroll" };

export default async function PayrollPage({ searchParams }: PageProps<"/payroll">) {
  const session = await requirePermission("payroll.manage");
  const { get } = readListParams(await searchParams);
  const tab = oneOf(get("tab"), ["terms"]) ?? "payslips";
  const months = recentMonths(session.today);
  const month = oneOf(get("month"), months) ?? months[0]!;

  return (
    <>
      <PageHeader
        title="Payroll"
        description="EduMame calculates and records pay. You send the money through your bank."
        actions={
          tab === "payslips" && (
            <ActionButton
              action={preparePayroll}
              values={{ month }}
              label={`Prepare ${formatMonth(month)}`}
              variant="default"
              size="default"
            />
          )
        }
      />
      <LinkTabs
        label="Payroll"
        current={tab}
        tabs={[
          { value: "payslips", label: "Payslips", href: "/payroll" },
          { value: "terms", label: "Pay terms", href: "/payroll?tab=terms" },
        ]}
      />
      {tab === "payslips" ? (
        <Payslips session={session} month={month} months={months} />
      ) : (
        <Terms session={session} />
      )}
    </>
  );
}

async function loadPeople(session: Session) {
  const supabase = await createClient();
  return unwrap(await supabase.rpc("list_payroll_staff", { p_institute_id: session.instituteId }));
}

type PayslipsProps = { session: Session; month: string; months: string[] };

async function Payslips({ session, month, months }: PayslipsProps) {
  const supabase = await createClient();
  const [slips, people] = await Promise.all([
    supabase.from("payslips").select("*").eq("month", month).limit(1000).then(unwrap),
    loadPeople(session),
  ]);
  const names = new Map(people.map((person) => [person.staff_id, person.full_name]));
  const rows = slips
    .map((slip) => ({ ...slip, name: names.get(slip.staff_id) ?? "–" }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const canApprove = can(session.roles, "payroll.approve");
  const money = (value: number | null) => formatMoney(value, session.currency);

  return (
    <>
      <ListToolbar
        action={"/payroll" as Route}
        filters={[
          {
            type: "select",
            name: "month",
            label: "Month",
            value: month,
            options: months.map((value) => ({ value, label: formatMonth(value) })),
          },
        ]}
      />
      <DataTable
        caption={`Payslips of ${formatMonth(month)}`}
        rows={rows}
        getRowKey={(row) => row.id}
        emptyState={
          <EmptyState
            title="No payslips for this month"
            description="Set the pay terms, mark staff attendance, and then prepare the month."
          />
        }
        columns={[
          { id: "name", header: "Name", cell: (row) => row.name },
          {
            id: "salary",
            header: "Salary",
            align: "end",
            cell: (row) => (
              <>
                {money(row.salary_pay)}
                {row.monthly_salary > 0 && (
                  <span className="block text-xs text-muted-foreground">
                    {row.employed_days - row.unpaid_days} of {row.month_days} days
                  </span>
                )}
              </>
            ),
          },
          {
            id: "lectures",
            header: "Lectures",
            align: "end",
            cell: (row) => (
              <>
                {money(row.lecture_pay)}
                {row.lecture_rate > 0 && (
                  <span className="block text-xs text-muted-foreground">
                    {row.lecture_count} × {money(row.lecture_rate)}
                  </span>
                )}
              </>
            ),
          },
          {
            id: "allowance",
            header: "Additions",
            align: "end",
            cell: (row) => money(row.allowance),
          },
          {
            id: "deductions",
            header: "Deductions",
            align: "end",
            cell: (row) => money(row.provident_fund + row.tax + row.other_deduction),
          },
          {
            id: "net",
            header: "Net pay",
            align: "end",
            cell: (row) => <span className="font-medium">{money(row.net_pay)}</span>,
          },
          { id: "status", header: "Status", cell: (row) => <StatusBadge status={row.status} /> },
          {
            id: "actions",
            header: "Actions",
            align: "end",
            cell: (row) => (
              <div className="flex justify-end gap-2">
                {row.status === "draft" && (
                  <FormDialog
                    trigger="Edit"
                    size="sm"
                    variant="outline"
                    title={`Payslip of ${row.name}`}
                    description="Salary and paid days come from the pay terms and staff attendance. Prepare the month again after you change those."
                    action={savePayslip}
                    fields={[
                      { type: "hidden", name: "id", value: row.id },
                      {
                        type: "number",
                        name: "lecture_count",
                        label: "Lectures",
                        required: true,
                        min: 0,
                        max: 1000,
                        defaultValue: row.lecture_count,
                      },
                      {
                        type: "amount",
                        name: "allowance",
                        label: "Additions",
                        defaultValue: row.allowance,
                      },
                      {
                        type: "amount",
                        name: "provident_fund",
                        label: "Provident fund",
                        defaultValue: row.provident_fund,
                      },
                      { type: "amount", name: "tax", label: "Tax", defaultValue: row.tax },
                      {
                        type: "amount",
                        name: "other_deduction",
                        label: "Other deductions",
                        defaultValue: row.other_deduction,
                      },
                      {
                        type: "text",
                        name: "note",
                        label: "Note",
                        hint: "Needed for additions and other deductions. The person can read it.",
                        defaultValue: row.note,
                      },
                    ]}
                  />
                )}
                {row.status === "draft" && canApprove && (
                  <ActionButton
                    action={approvePayslip}
                    values={{ id: row.id }}
                    label="Approve"
                    variant="default"
                  />
                )}
                {row.status !== "draft" && (
                  <Button asChild size="sm" variant="outline">
                    <Link href={`/print/payslip/${row.id}` as Route}>Print</Link>
                  </Button>
                )}
                {row.status === "approved" && (
                  <>
                    <FormDialog
                      trigger="Mark as paid"
                      size="sm"
                      variant="outline"
                      title={`${row.name}: ${money(row.net_pay)}`}
                      description="Record this after you sent the money. It cannot be undone."
                      action={recordPayslipPayment}
                      submitLabel="Mark as paid"
                      fields={[
                        { type: "hidden", name: "id", value: row.id },
                        {
                          type: "date",
                          name: "paid_on",
                          label: "Paid on",
                          required: true,
                          defaultValue: session.today,
                        },
                        {
                          type: "select",
                          name: "method",
                          label: "Method",
                          required: true,
                          options: toOptions(PAY_METHODS),
                        },
                        { type: "text", name: "reference", label: "Reference", wide: true },
                      ]}
                    />
                    {canApprove && (
                      <ActionButton
                        action={reopenPayslip}
                        values={{ id: row.id }}
                        label="Reopen"
                        confirm={{
                          title: "Reopen this payslip?",
                          description: "It becomes a draft, and the person no longer sees it.",
                        }}
                      />
                    )}
                  </>
                )}
              </div>
            ),
          },
        ]}
      />
    </>
  );
}

async function Terms({ session }: { session: Session }) {
  const supabase = await createClient();
  const [terms, people] = await Promise.all([
    supabase
      .from("pay_terms")
      .select("id, staff_id, effective_from, monthly_salary, lecture_rate")
      .order("effective_from", { ascending: false })
      .limit(1000)
      .then(unwrap),
    loadPeople(session),
  ]);
  const thisMonth = `${session.today.slice(0, 7)}-01`;
  const rows = people
    .filter((person) => person.employment_status === "active")
    .map((person) => {
      const own = terms.filter((row) => row.staff_id === person.staff_id);
      return {
        ...person,
        current: own.find((row) => row.effective_from <= thisMonth),
        next: own.findLast((row) => row.effective_from > thisMonth),
      };
    });
  const money = (value: number | undefined) => (value ? formatMoney(value, session.currency) : "–");

  return (
    <DataTable
      caption="Pay terms"
      rows={rows}
      getRowKey={(row) => row.staff_id}
      emptyState={
        <EmptyState title="No staff records" description="An administrator adds them on Staff." />
      }
      columns={[
        { id: "name", header: "Name", cell: (row) => row.full_name },
        { id: "number", header: "Employee no.", cell: (row) => row.employee_no },
        {
          id: "salary",
          header: "Monthly salary",
          align: "end",
          cell: (row) => money(row.current?.monthly_salary),
        },
        {
          id: "rate",
          header: "For each lecture",
          align: "end",
          cell: (row) => money(row.current?.lecture_rate),
        },
        { id: "from", header: "Since", cell: (row) => formatDate(row.current?.effective_from) },
        {
          id: "next",
          header: "Next change",
          cell: (row) => formatDate(row.next?.effective_from),
        },
        {
          id: "actions",
          header: "Actions",
          align: "end",
          cell: (row) => (
            <FormDialog
              trigger={row.current ? "Change" : "Set pay"}
              size="sm"
              variant="outline"
              title={`Pay of ${row.full_name}`}
              description="Enter a monthly salary, a rate for each lecture, or both. The new terms apply to whole months."
              action={savePayTerms}
              fields={[
                { type: "hidden", name: "staff_id", value: row.staff_id },
                {
                  type: "date",
                  name: "effective_from",
                  label: "From the first day of",
                  required: true,
                  wide: true,
                  defaultValue: thisMonth,
                },
                {
                  type: "amount",
                  name: "monthly_salary",
                  label: "Monthly salary",
                  defaultValue: row.current?.monthly_salary,
                },
                {
                  type: "amount",
                  name: "lecture_rate",
                  label: "For each lecture",
                  defaultValue: row.current?.lecture_rate,
                },
              ]}
            />
          ),
        },
      ]}
    />
  );
}
