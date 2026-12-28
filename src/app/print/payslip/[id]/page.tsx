import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { formatMonth, type PayslipSnapshot } from "@/features/payroll/values";
import { requirePermission } from "@/lib/auth/session";
import { logoUrl } from "@/lib/files";
import { formatDate, formatMoney, humanize } from "@/lib/format";
import { isUuid } from "@/lib/list-params";
import { createClient } from "@/lib/supabase/server";

export const metadata: Metadata = { title: "Payslip" };

export default async function PayslipPage({ params }: PageProps<"/print/payslip/[id]">) {
  const session = await requirePermission("payslips.read");
  const { id } = await params;
  if (!isUuid(id)) notFound();
  const supabase = await createClient();
  const { data: slip } = await supabase
    .from("payslips")
    .select("*")
    .eq("id", id)
    .neq("status", "draft")
    .maybeSingle();
  if (!slip) notFound();

  const { institute, staff } = slip.snapshot as unknown as PayslipSnapshot;
  const logo = logoUrl(session);
  const money = (value: number | null) => formatMoney(value, slip.currency);
  const rows: [label: string, value: string][] = [
    ...(slip.monthly_salary > 0
      ? ([
          [
            `Salary: ${slip.employed_days - slip.unpaid_days} of ${slip.month_days} days of ${money(slip.monthly_salary)}`,
            money(slip.salary_pay),
          ],
        ] as [string, string][])
      : []),
    ...(slip.lecture_rate > 0
      ? ([
          [
            `Lectures: ${slip.lecture_count} × ${money(slip.lecture_rate)}`,
            money(slip.lecture_pay),
          ],
        ] as [string, string][])
      : []),
    ...(
      [
        ["Additions", slip.allowance, ""],
        ["Provident fund", slip.provident_fund, "− "],
        ["Tax", slip.tax, "− "],
        ["Other deductions", slip.other_deduction, "− "],
      ] as const
    ).flatMap(([label, value, sign]): [string, string][] =>
      value > 0 ? [[label, `${sign}${money(value)}`]] : [],
    ),
  ];

  return (
    <article className="space-y-6 border border-neutral-300 p-8">
      <header className="flex flex-wrap items-start justify-between gap-4">
        <div>
          {logo && (
            // eslint-disable-next-line @next/next/no-img-element -- a private file behind a redirect
            <img src={logo} alt="" className="mb-2 h-14 w-auto" />
          )}
          <p className="text-lg font-semibold">{institute.name}</p>
          <p className="text-sm whitespace-pre-line">
            {[institute.address, institute.phone, institute.email].filter(Boolean).join("\n")}
          </p>
        </div>
        <div className="text-right">
          <h1 className="text-xl font-semibold">Payslip</h1>
          <p className="text-sm">{formatMonth(slip.month)}</p>
          <p className="text-sm">{slip.payslip_no}</p>
        </div>
      </header>
      <p className="text-sm">
        <span className="block text-base font-semibold">{staff.name}</span>
        {[staff.employee_no, staff.designation].filter(Boolean).join(", ")}
      </p>
      <table className="w-full text-sm">
        <tbody>
          {rows.map(([label, value]) => (
            <tr key={label} className="border-b border-neutral-300">
              <th scope="row" className="py-2 text-left font-normal">
                {label}
              </th>
              <td className="py-2 text-right tabular-nums">{value}</td>
            </tr>
          ))}
          <tr className="text-lg font-semibold">
            <th scope="row" className="py-3 text-left">
              Net pay
            </th>
            <td className="py-3 text-right tabular-nums">{money(slip.net_pay)}</td>
          </tr>
        </tbody>
      </table>
      {slip.note && <p className="text-sm">Note: {slip.note}</p>}
      <p className="text-sm">
        {slip.paid_on
          ? `Paid on ${formatDate(slip.paid_on)}, ${humanize(slip.paid_method!)}${slip.paid_reference ? `, ${slip.paid_reference}` : ""}`
          : "Not paid yet"}
      </p>
      <p className="text-xs text-neutral-600">
        This payslip was made by a computer and needs no signature.
      </p>
    </article>
  );
}
