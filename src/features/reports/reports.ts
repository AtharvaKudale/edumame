import "server-only";

import type { Cell } from "@/lib/csv";
import { unwrap } from "@/lib/errors";
import { humanize } from "@/lib/format";
import type { Permission } from "@/lib/permissions";
import type { createClient } from "@/lib/supabase/server";

type Client = Awaited<ReturnType<typeof createClient>>;

export type ReportInput = {
  instituteId: string;
  from: string;
  to: string;
  course: string | undefined;
  batch: string | undefined;
  subject: string | undefined;
  /** Part of a student's name or admission number. */
  search: string | undefined;
  /** Rows to return, as first and last index. */
  range: readonly [number, number];
};

export type ReportColumn = {
  header: string;
  type?: "number" | "money" | "date" | "month" | "percent";
};

export type ReportFilter = "dates" | "course" | "batch" | "subject" | "student";

type Report = {
  label: string;
  permission: Permission;
  filters: readonly ReportFilter[];
  columns: readonly ReportColumn[];
  load: (supabase: Client, input: ReportInput) => Promise<{ rows: Cell[][]; total: number }>;
};

const period = ({ instituteId, from, to }: ReportInput) => ({
  p_institute_id: instituteId,
  p_from: from,
  p_to: to,
});

const ofClass = ({ batch, subject, search }: ReportInput) => ({
  p_batch_id: batch,
  p_subject_id: subject,
  p_search: search,
});

const ofFees = ({ course, batch }: ReportInput) => ({ p_course_id: course, p_batch_id: batch });

/** The rows come from functions that run with the rights of the signed-in user. */
export const REPORTS = {
  admissions: {
    label: "Admissions",
    permission: "reports.admissions",
    filters: ["dates"],
    columns: [
      { header: "Month", type: "month" },
      { header: "Source" },
      { header: "Enquiries", type: "number" },
      { header: "Applied", type: "number" },
      { header: "Admitted", type: "number" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc("report_enquiries", period(input), { count: "exact" })
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.month,
          humanize(row.source),
          row.enquiries,
          row.applied,
          row.admitted,
        ]),
      };
    },
  },
  enrollments: {
    label: "Enrollments",
    permission: "reports.admissions",
    filters: ["dates", "course"],
    columns: [
      { header: "Course" },
      { header: "Batch" },
      { header: "Year" },
      { header: "Seats", type: "number" },
      { header: "Active", type: "number" },
      { header: "Joined in period", type: "number" },
      { header: "Completed", type: "number" },
      { header: "Withdrawn", type: "number" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc(
          "report_enrollments",
          { ...period(input), p_course_id: input.course },
          { count: "exact" },
        )
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.course_name,
          row.batch_name,
          row.year_name,
          row.capacity,
          row.active,
          row.joined,
          row.completed,
          row.withdrawn,
        ]),
      };
    },
  },
  attendance: {
    label: "Attendance",
    permission: "reports.attendance",
    filters: ["dates", "batch", "subject", "student"],
    columns: [
      { header: "Admission no." },
      { header: "Student" },
      { header: "Batch" },
      { header: "Classes", type: "number" },
      { header: "Present", type: "number" },
      { header: "Late", type: "number" },
      { header: "Absent", type: "number" },
      { header: "Excused", type: "number" },
      { header: "Attendance", type: "percent" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc("report_attendance", { ...period(input), ...ofClass(input) }, { count: "exact" })
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.admission_no,
          row.student_name,
          row.batch_name,
          row.classes,
          row.present,
          row.late,
          row.absent,
          row.excused,
          row.percentage,
        ]),
      };
    },
  },
  entries: {
    label: "Attendance history",
    permission: "reports.attendance",
    filters: ["dates", "batch", "subject", "student"],
    columns: [
      { header: "Date", type: "date" },
      { header: "Admission no." },
      { header: "Student" },
      { header: "Batch" },
      { header: "Subject" },
      { header: "Status" },
      { header: "Remarks" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc(
          "report_attendance_entries",
          { ...period(input), ...ofClass(input) },
          { count: "exact" },
        )
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.held_on,
          row.admission_no,
          row.student_name,
          row.batch_name,
          row.subject_name,
          humanize(row.status),
          row.remarks,
        ]),
      };
    },
  },
  collections: {
    label: "Collections",
    permission: "reports.finance",
    filters: ["dates", "course", "batch"],
    columns: [
      { header: "Month", type: "month" },
      { header: "Method" },
      { header: "Payments", type: "number" },
      { header: "Amount", type: "money" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc("report_collections", { ...period(input), ...ofFees(input) }, { count: "exact" })
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.month,
          humanize(row.method),
          row.payments,
          row.amount,
        ]),
      };
    },
  },
  branches: {
    label: "Branches",
    permission: "reports.finance",
    filters: ["dates"],
    columns: [
      { header: "Branch" },
      { header: "Batches", type: "number" },
      { header: "Active students", type: "number" },
      { header: "Collected in period", type: "money" },
      { header: "Outstanding now", type: "money" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc("report_branches", period(input), { count: "exact" })
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.branch_name,
          row.batches,
          row.students,
          row.collected,
          row.outstanding,
        ]),
      };
    },
  },
  payments: {
    label: "Payments",
    permission: "reports.finance",
    filters: ["dates", "course", "batch", "student"],
    columns: [
      { header: "Paid on", type: "date" },
      { header: "Receipt" },
      { header: "Invoice" },
      { header: "Admission no." },
      { header: "Student" },
      { header: "Batch" },
      { header: "Method" },
      { header: "Reference" },
      { header: "Amount", type: "money" },
      { header: "Status" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc(
          "report_payments",
          { ...period(input), ...ofFees(input), p_search: input.search },
          { count: "exact" },
        )
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.paid_on,
          row.receipt_no,
          row.invoice_no,
          row.admission_no,
          row.student_name,
          row.batch_name,
          humanize(row.method),
          row.reference_no,
          row.amount,
          humanize(row.status),
        ]),
      };
    },
  },
  dues: {
    label: "Dues",
    permission: "reports.finance",
    filters: ["course", "batch"],
    columns: [
      { header: "Invoice" },
      { header: "Admission no." },
      { header: "Student" },
      { header: "Batch" },
      { header: "Total", type: "money" },
      { header: "Discounts", type: "money" },
      { header: "Paid", type: "money" },
      { header: "Balance", type: "money" },
      { header: "Overdue", type: "money" },
      { header: "Next due", type: "date" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc(
          "report_dues",
          { p_institute_id: input.instituteId, ...ofFees(input) },
          { count: "exact" },
        )
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.invoice_no,
          row.admission_no,
          row.student_name,
          row.batch_name,
          row.total_amount,
          row.adjusted,
          row.paid,
          row.balance,
          row.overdue,
          row.next_due_on,
        ]),
      };
    },
  },
  exams: {
    label: "Exams",
    permission: "reports.academics",
    filters: ["dates", "batch", "subject"],
    columns: [
      { header: "Exam" },
      { header: "Subject" },
      { header: "Batch" },
      { header: "Students", type: "number" },
      { header: "Average", type: "number" },
      { header: "Highest", type: "number" },
      { header: "Lowest", type: "number" },
      { header: "Out of", type: "number" },
      { header: "Passed", type: "number" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc(
          "report_exams",
          { ...period(input), p_batch_id: input.batch, p_subject_id: input.subject },
          { count: "exact" },
        )
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.title,
          row.subject_name,
          row.batch_name,
          row.students,
          row.average,
          row.highest,
          row.lowest,
          row.max_marks,
          row.passed,
        ]),
      };
    },
  },
  performance: {
    label: "Student performance",
    permission: "reports.academics",
    filters: ["dates", "batch", "subject", "student"],
    columns: [
      { header: "Admission no." },
      { header: "Student" },
      { header: "Batch" },
      { header: "Subject" },
      { header: "Exams", type: "number" },
      { header: "Average", type: "percent" },
      { header: "Best", type: "percent" },
      { header: "Lowest", type: "percent" },
      { header: "Latest", type: "percent" },
      { header: "Passed", type: "number" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc("report_performance", { ...period(input), ...ofClass(input) }, { count: "exact" })
        .range(...input.range);
      return {
        total: result.count ?? 0,
        rows: unwrap(result).map((row) => [
          row.admission_no,
          row.student_name,
          row.batch_name,
          row.subject_name,
          row.exams,
          row.average,
          row.best,
          row.lowest,
          row.latest,
          row.passed,
        ]),
      };
    },
  },
} satisfies Record<string, Report>;

export type ReportKey = keyof typeof REPORTS;
export const REPORT_KEYS = Object.keys(REPORTS) as ReportKey[];
export const getReport = (key: ReportKey): Report => REPORTS[key];
