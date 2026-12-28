import type { Route } from "next";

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

  const [students, enquiries, followups, applications, adjustments, dues, absent] =
    await Promise.all([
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
    ]);

  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {students !== null && (
          <StatCard label="Active students" value={students} href="/students" />
        )}
        {enquiries !== null && (
          <StatCard label="Open enquiries" value={enquiries} href="/enquiries" />
        )}
        {followups !== null && (
          <StatCard
            label="Follow-ups due"
            value={followups}
            href={"/enquiries?tab=followups" as Route}
          />
        )}
        {applications !== null && (
          <StatCard label="Applications to review" value={applications} href="/applications" />
        )}
        {absent !== null && (
          <StatCard label="Absences today" value={absent} href="/attendance" note="Per class" />
        )}
        {dues && (
          <>
            <StatCard
              label="Collected this month"
              value={formatMoney(dues.collected_this_month, session.currency)}
            />
            <StatCard
              label="Outstanding fees"
              value={formatMoney(dues.outstanding, session.currency)}
              href="/fees"
            />
            <StatCard
              label="Overdue fees"
              value={formatMoney(dues.overdue, session.currency)}
              href="/fees"
            />
          </>
        )}
        {adjustments !== null && (
          <StatCard label="Discounts to approve" value={adjustments} href="/fees" />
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
