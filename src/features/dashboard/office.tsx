import type { Route } from "next";

import { AttentionPanel, attention } from "@/features/dashboard/attention";
import { Shortcuts } from "@/features/dashboard/shortcuts";
import { StatCard } from "@/components/shared/stat-card";
import { ReportCharts } from "@/features/reports/report-charts";
import type { Session } from "@/lib/auth/session";
import { unwrap } from "@/lib/errors";
import { formatMoney } from "@/lib/format";
import { can, getScopes, type Permission } from "@/lib/permissions";
import { createClient } from "@/lib/supabase/server";

const countOf = ({ count, error }: { count: number | null; error: unknown }) => {
  if (error) throw error;
  return count ?? 0;
};

/** Counts for the office. Each needs its permission, and RLS limits a branch manager to the branch. */
export async function OfficeOverview({ session }: { session: Session }) {
  const supabase = await createClient();
  const allows = (permission: Permission) =>
    getScopes(session.roles, permission).some(
      (scope) => scope === "institute" || scope === "branch",
    );
  const head = { count: "exact", head: true } as const;
  const from = new Date(Date.parse(session.today) - 180 * 86_400_000).toISOString().slice(0, 10);

  const [
    students,
    enquiries,
    followups,
    applications,
    adjustments,
    dues,
    absent,
    joins,
    leaves,
    staffLeaves,
    tickets,
    payslips,
    overdue,
  ] = await Promise.all([
    allows("students.read")
      ? supabase.from("students").select("id", head).eq("status", "active").then(countOf)
      : null,
    allows("enquiries.read")
      ? supabase
          .from("enquiries")
          .select("id", head)
          .not("status", "in", "(converted,lost,admitted)")
          .then(countOf)
      : null,
    allows("enquiries.read")
      ? supabase
          .from("enquiry_followups")
          .select("id, enquiries!inner(status)", head)
          .is("completed_at", null)
          .lte("next_follow_up_on", session.today)
          .not("enquiries.status", "in", "(admitted,lost)")
          .then(countOf)
      : null,
    allows("applications.read")
      ? supabase
          .from("admission_applications")
          .select("id", head)
          .in("status", ["submitted", "under_review"])
          .then(countOf)
      : null,
    allows("adjustments.approve")
      ? supabase.from("fee_adjustments").select("id", head).eq("status", "pending").then(countOf)
      : null,
    allows("invoices.read")
      ? supabase
          .rpc("get_fee_totals", { p_institute_id: session.instituteId })
          .single()
          .then(unwrap)
      : null,
    allows("attendance.read")
      ? supabase
          .from("attendance_records")
          .select("id, attendance_sessions!inner(held_on)", head)
          .eq("status", "absent")
          .eq("attendance_sessions.held_on", session.today)
          .then(countOf)
      : null,
    allows("join_requests.manage")
      ? supabase.from("join_requests").select("id", head).eq("status", "pending").then(countOf)
      : null,
    allows("leave.decide")
      ? supabase
          .from("leave_requests")
          .select("id", head)
          .eq("status", "pending")
          .gte("ends_on", session.today)
          .then(countOf)
      : null,
    allows("staff_leave.decide")
      ? supabase
          .from("staff_leave_requests")
          .select("id", head)
          .eq("status", "pending")
          .gte("ends_on", session.today)
          .then(countOf)
      : null,
    allows("helpdesk.manage")
      ? supabase.from("help_tickets").select("id", head).eq("status", "open").then(countOf)
      : null,
    allows("payroll.approve")
      ? supabase.from("payslips").select("id", head).eq("status", "draft").then(countOf)
      : null,
    allows("invoices.read")
      ? supabase
          .from("invoice_balances")
          .select("invoice_id", head)
          .eq("state", "overdue")
          .then(countOf)
      : null,
  ]);

  const items = [
    ...attention(followups, "person to call back", "people to call back", {
      note: "The day for the call has come.",
      action: "Call",
      href: "/enquiries?tab=followups" as Route,
    }),
    ...attention(joins, "request to join", "requests to join", {
      note: "Nobody gets access before you approve.",
      action: "Decide",
      href: "/join-requests?status=pending" as Route,
    }),
    ...attention(applications, "application to review", "applications to review", {
      action: "Review",
      href: "/applications" as Route,
    }),
    ...attention(leaves, "student asks for leave", "students ask for leave", {
      action: "Decide",
      href: "/leave?status=pending" as Route,
    }),
    ...attention(staffLeaves, "member of staff asks for leave", "members of staff ask for leave", {
      action: "Decide",
      href: "/staff-leave?status=pending" as Route,
    }),
    ...attention(adjustments, "discount to approve", "discounts to approve", {
      action: "Decide",
      href: "/fees?tab=requests" as Route,
    }),
    ...attention(payslips, "payslip to approve", "payslips to approve", {
      action: "Check",
      href: "/payroll" as Route,
    }),
    ...attention(tickets, "open help ticket", "open help tickets", {
      action: "Answer",
      href: "/helpdesk?status=open" as Route,
    }),
    ...attention(overdue, "overdue invoice", "overdue invoices", {
      note: dues
        ? `${formatMoney(dues.overdue, session.currency)} should have been paid.`
        : undefined,
      action: "See who",
      href: "/fees?state=overdue" as Route,
      isLate: true,
    }),
  ];

  return (
    <>
      <AttentionPanel items={items} />
      <Shortcuts roles={session.roles} />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {students !== null && (
          <StatCard label="Active students" value={students} href="/students" />
        )}
        {absent !== null && (
          <StatCard label="Absences today" value={absent} href="/attendance" note="Per class" />
        )}
        {enquiries !== null && (
          <StatCard label="Open enquiries" value={enquiries} href="/enquiries" />
        )}
        {dues && (
          <>
            <StatCard
              label="Collected this month"
              value={formatMoney(dues.collected_this_month, session.currency)}
            />
            <StatCard
              label="Still to be paid"
              value={formatMoney(dues.outstanding, session.currency)}
              href="/fees"
            />
          </>
        )}
      </div>
      <div className="grid gap-4 *:min-w-0 lg:grid-cols-2">
        {(["admissions", "collections"] as const).map(
          (report) =>
            can(
              session.roles,
              report === "admissions" ? "reports.admissions" : "reports.finance",
            ) && (
              <ReportCharts
                key={report}
                report={report}
                instituteId={session.instituteId}
                currency={session.currency}
                from={from}
                to={session.today}
              />
            ),
        )}
      </div>
    </>
  );
}
