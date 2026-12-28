"use server";

import type { Route } from "next";
import { redirect } from "next/navigation";
import { z } from "zod";

import { ADJUSTMENT_KINDS, PAYMENT_METHODS } from "@/features/finance/values";
import { defineAction } from "@/lib/actions/define-action";
import { unwrap, unwrapChanged } from "@/lib/errors";
import { amount, date, id, optionalId, optionalText, text } from "@/lib/validations/fields";

export const createFeeStructure = defineAction(
  {
    permission: "fee_structures.manage",
    schema: z.object({
      name: text(120),
      course_id: id,
      academic_year_id: id,
      batch_id: optionalId,
    }),
  },
  async ({ input, session, supabase }) => {
    const created = unwrapChanged(
      await supabase
        .from("fee_structures")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    redirect(`/fee-structures/${created.id}` as Route);
  },
);

export const addFeeItem = defineAction(
  {
    permission: "fee_structures.manage",
    schema: z.object({ fee_structure_id: id, name: text(120), amount }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("fee_structure_items")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    return "Fee item added";
  },
);

export const addFeeTerm = defineAction(
  {
    permission: "fee_structures.manage",
    schema: z.object({ fee_structure_id: id, due_on: date, amount }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase
        .from("fee_structure_terms")
        .insert({ ...input, institute_id: session.instituteId })
        .select("id"),
    );
    return "Installment added";
  },
);

export const removeFeeItem = defineAction(
  { permission: "fee_structures.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase.from("fee_structure_items").delete().eq("id", input.id).select("id"),
    );
    return "Fee item removed";
  },
);

export const removeFeeTerm = defineAction(
  { permission: "fee_structures.manage", schema: z.object({ id }) },
  async ({ input, supabase }) => {
    unwrapChanged(
      await supabase.from("fee_structure_terms").delete().eq("id", input.id).select("id"),
    );
    return "Installment removed";
  },
);

export const setFeeStructureStatus = defineAction(
  {
    permission: "fee_structures.manage",
    schema: z.object({ id, status: z.enum(["active", "archived"]) }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("set_fee_structure_status", {
        p_fee_structure_id: input.id,
        p_status: input.status,
      }),
    );
    return input.status === "active" ? "Fee structure activated" : "Fee structure archived";
  },
);

export const issueBatchInvoices = defineAction(
  {
    permission: "invoices.manage",
    schema: z.object({ fee_structure_id: id, batch_id: id }),
  },
  async ({ input, supabase }) => {
    const count = unwrap(
      await supabase.rpc("issue_batch_invoices", {
        p_fee_structure_id: input.fee_structure_id,
        p_batch_id: input.batch_id,
      }),
    );
    return count === 1 ? "1 invoice issued" : `${count} invoices issued`;
  },
);

export const issueInvoice = defineAction(
  {
    permission: "invoices.manage",
    schema: z.object({ fee_structure_id: id, enrollment_id: id }),
  },
  async ({ input, supabase }) => {
    const invoiceId = unwrap(
      await supabase.rpc("issue_invoice", {
        p_enrollment_id: input.enrollment_id,
        p_fee_structure_id: input.fee_structure_id,
      }),
    );
    redirect(`/fees/${invoiceId}` as Route);
  },
);

export const cancelInvoice = defineAction(
  { permission: "invoices.manage", schema: z.object({ id, reason: text(500) }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("cancel_invoice", { p_invoice_id: input.id, p_reason: input.reason }),
    );
    return "Invoice cancelled";
  },
);

export const recordPayment = defineAction(
  {
    permission: "payments.record",
    schema: z.object({
      invoice_id: id,
      amount,
      method: z.enum(PAYMENT_METHODS),
      reference_no: optionalText(80),
      paid_on: date,
      // Comes from the form, so sending it twice records one payment.
      idempotency_key: id,
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("record_payment", {
        p_invoice_id: input.invoice_id,
        p_amount: input.amount,
        p_method: input.method,
        p_reference_no: input.reference_no!,
        p_paid_on: input.paid_on,
        p_idempotency_key: input.idempotency_key,
      }),
    );
    return "Payment recorded and receipt issued";
  },
);

export const voidPayment = defineAction(
  { permission: "payments.void", schema: z.object({ id, reason: text(500) }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("void_payment", { p_payment_id: input.id, p_reason: input.reason }));
    return "Payment voided";
  },
);

export const requestAdjustment = defineAction(
  {
    permission: "adjustments.request",
    schema: z.object({
      invoice_id: id,
      kind: z.enum(ADJUSTMENT_KINDS),
      amount,
      reason: text(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("request_adjustment", {
        p_invoice_id: input.invoice_id,
        p_kind: input.kind,
        p_amount: input.amount,
        p_reason: input.reason,
      }),
    );
    return "Request sent for approval";
  },
);

export const decideAdjustment = defineAction(
  {
    permission: "adjustments.approve",
    schema: z.object({
      id,
      decision: z.enum(["approved", "rejected"]),
      note: optionalText(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("decide_adjustment", {
        p_adjustment_id: input.id,
        p_decision: input.decision,
        p_note: input.note ?? undefined,
      }),
    );
    return input.decision === "approved" ? "Adjustment approved" : "Adjustment rejected";
  },
);
