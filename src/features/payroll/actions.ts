"use server";

import { z } from "zod";

import { PAY_METHODS } from "@/features/payroll/values";
import { defineAction } from "@/lib/actions/define-action";
import { unwrap } from "@/lib/errors";
import { amount, date, id, integer, optionalText } from "@/lib/validations/fields";

const optionalAmount = amount.optional().transform((value) => value ?? 0);

export const savePayTerms = defineAction(
  {
    permission: "payroll.manage",
    schema: z.object({
      staff_id: id,
      effective_from: date,
      monthly_salary: optionalAmount,
      lecture_rate: optionalAmount,
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("save_pay_terms", {
        p_staff_id: input.staff_id,
        p_effective_from: input.effective_from,
        p_monthly_salary: input.monthly_salary,
        p_lecture_rate: input.lecture_rate,
      }),
    );
    return "Pay terms saved";
  },
);

export const preparePayroll = defineAction(
  { permission: "payroll.manage", schema: z.object({ month: date }) },
  async ({ input, session, supabase }) => {
    const count = unwrap(
      await supabase.rpc("prepare_payroll", {
        p_institute_id: session.instituteId,
        p_month: input.month,
      }),
    );
    return count === 1 ? "1 draft prepared" : `${count} drafts prepared`;
  },
);

export const savePayslip = defineAction(
  {
    permission: "payroll.manage",
    schema: z.object({
      id,
      lecture_count: integer(0, 1000),
      allowance: optionalAmount,
      provident_fund: optionalAmount,
      tax: optionalAmount,
      other_deduction: optionalAmount,
      note: optionalText(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("save_payslip", {
        p_payslip_id: input.id,
        p_lecture_count: input.lecture_count,
        p_allowance: input.allowance,
        p_provident_fund: input.provident_fund,
        p_tax: input.tax,
        p_other_deduction: input.other_deduction,
        p_note: input.note ?? undefined,
      }),
    );
    return "Payslip saved";
  },
);

export const approvePayslip = defineAction(
  { permission: "payroll.approve", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("approve_payslip", { p_payslip_id: input.id }));
    return "Payslip approved";
  },
);

export const reopenPayslip = defineAction(
  { permission: "payroll.approve", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("reopen_payslip", { p_payslip_id: input.id }));
    return "Payslip is a draft again";
  },
);

export const recordPayslipPayment = defineAction(
  {
    permission: "payroll.manage",
    schema: z.object({
      id,
      paid_on: date,
      method: z.enum(PAY_METHODS, { error: "Choose an option" }),
      reference: optionalText(100),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("record_payslip_payment", {
        p_payslip_id: input.id,
        p_paid_on: input.paid_on,
        p_method: input.method,
        p_reference: input.reference ?? undefined,
      }),
    );
    return "Payment recorded";
  },
);
