export const PAY_METHODS = ["bank_transfer", "upi", "cheque", "cash"] as const;

/** Written when a payslip is approved. */
export type PayslipSnapshot = {
  institute: { name: string; address: string | null; phone: string | null; email: string | null };
  staff: { name: string; employee_no: string; designation: string | null };
};
