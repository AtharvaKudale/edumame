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
  batch: string | undefined;
  /** Rows to return, as first and last index. */
  range: readonly [number, number];
};

export type ReportColumn = {
  header: string;
  type?: "number" | "money" | "date" | "month" | "percent";
};

type Report = {
  label: string;
  permission: Permission;
  usesDates: boolean;
  usesBatch: boolean;
  columns: readonly ReportColumn[];
  load: (supabase: Client, input: ReportInput) => Promise<{ rows: Cell[][]; total: number }>;
};

const period = ({ instituteId, from, to }: ReportInput) => ({
  p_institute_id: instituteId,
  p_from: from,
  p_to: to,
});

/** The rows come from functions that run with the rights of the signed-in user. */
export const REPORTS = {
  admissions: {
    label: "Admissions",
    permission: "reports.admissions",
    usesDates: true,
    usesBatch: false,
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
  attendance: {
    label: "Attendance",
    permission: "reports.attendance",
    usesDates: true,
    usesBatch: true,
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
        .rpc("report_attendance", { ...period(input), p_batch_id: input.batch }, { count: "exact" })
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
  collections: {
    label: "Collections",
    permission: "reports.finance",
    usesDates: true,
    usesBatch: false,
    columns: [
      { header: "Month", type: "month" },
      { header: "Method" },
      { header: "Payments", type: "number" },
      { header: "Amount", type: "money" },
    ],
    load: async (supabase, input) => {
      const result = await supabase
        .rpc("report_collections", period(input), { count: "exact" })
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
  dues: {
    label: "Dues",
    permission: "reports.finance",
    usesDates: false,
    usesBatch: true,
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
          { p_institute_id: input.instituteId, p_batch_id: input.batch },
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
    usesDates: true,
    usesBatch: true,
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
        .rpc("report_exams", { ...period(input), p_batch_id: input.batch }, { count: "exact" })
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
} satisfies Record<string, Report>;

export type ReportKey = keyof typeof REPORTS;
export const REPORT_KEYS = Object.keys(REPORTS) as ReportKey[];
export const getReport = (key: ReportKey): Report => REPORTS[key];
