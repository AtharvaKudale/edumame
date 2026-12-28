"use server";

import { z } from "zod";

import { readBankCsv } from "@/features/finance/bank-csv";
import { defineAction } from "@/lib/actions/define-action";
import { ActionError, unwrap } from "@/lib/errors";
import { date, id, optionalText, text } from "@/lib/validations/fields";

const permission = "payments.reconcile";

export const importStatement = defineAction(
  {
    permission,
    schema: z.object({
      account_name: text(80),
      file: z.string({ error: "Choose a file" }).max(1_000_000, "Use a file under 900 KB"),
      file_name: text(200),
    }),
  },
  async ({ input, session, supabase }) => {
    const result = readBankCsv(input.file);
    if ("error" in result) throw new ActionError(result.error);
    const counts = z.object({ added: z.number(), known: z.number(), matched: z.number() }).parse(
      unwrap(
        await supabase.rpc("import_bank_statement", {
          p_institute_id: session.instituteId,
          p_account_name: input.account_name,
          p_file_name: input.file_name,
          p_lines: result.deposits,
        }),
      ),
    );
    const known = counts.known > 0 ? `, ${counts.known} already known` : "";
    return `Deposits added: ${counts.added}, matched: ${counts.matched}${known}`;
  },
);

export const matchAgain = defineAction(
  { permission, schema: z.object({}) },
  async ({ session, supabase }) => {
    const count = unwrap(
      await supabase.rpc("match_bank_lines", { p_institute_id: session.instituteId }),
    );
    return count === 1 ? "1 deposit matched" : `${count} deposits matched`;
  },
);

export const matchLine = defineAction(
  {
    permission,
    schema: z.object({
      line_id: id,
      payment_ids: z.array(id).min(1, "Choose at least one payment"),
      note: optionalText(500),
    }),
  },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("match_bank_line", {
        p_line_id: input.line_id,
        p_payment_ids: input.payment_ids,
        p_note: input.note ?? undefined,
      }),
    );
    return "Deposit matched";
  },
);

export const ignoreLine = defineAction(
  { permission, schema: z.object({ line_id: id, note: text(500) }) },
  async ({ input, supabase }) => {
    unwrap(
      await supabase.rpc("ignore_bank_line", { p_line_id: input.line_id, p_note: input.note }),
    );
    return "Deposit marked as not a fee";
  },
);

export const reopenLine = defineAction(
  { permission, schema: z.object({ line_id: id }) },
  async ({ input, supabase }) => {
    unwrap(await supabase.rpc("reopen_bank_line", { p_line_id: input.line_id }));
    return "Deposit is open again";
  },
);

export const saveCashCount = defineAction(
  {
    permission,
    schema: z.object({
      counted_on: date,
      // Zero is a valid count.
      counted: z
        .string({ error: "Enter an amount" })
        .trim()
        .regex(/^\d{1,10}(\.\d{1,2})?$/, "Enter an amount such as 1500 or 0")
        .transform(Number),
      note: optionalText(500),
    }),
  },
  async ({ input, session, supabase }) => {
    unwrap(
      await supabase.rpc("save_cash_count", {
        p_institute_id: session.instituteId,
        p_counted_on: input.counted_on,
        p_counted: input.counted,
        p_note: input.note ?? undefined,
      }),
    );
    return "Cash count saved";
  },
);
