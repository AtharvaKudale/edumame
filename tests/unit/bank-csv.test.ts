import { describe, expect, it } from "vitest";

import { parseBankDate, parseCsv, readBankCsv } from "@/features/finance/bank-csv";

const deposits = (text: string) => {
  const result = readBankCsv(text);
  if ("error" in result) throw new Error(result.error);
  return result.deposits;
};
const error = (text: string) => {
  const result = readBankCsv(text);
  return "error" in result ? result.error : undefined;
};

describe("readBankCsv", () => {
  it("reads a file with withdrawal and deposit columns, a preamble and a summary", () => {
    expect(
      deposits(
        [
          "Account No :,50100000000000",
          "",
          "Date,Narration,Chq./Ref.No.,Value Dt,Withdrawal Amt.,Deposit Amt.,Closing Balance",
          '01/12/26,"UPI-AARAV, FEES",0000412345678901,01/12/26,,"1,23,456.50","2,00,000.00"',
          "02/12/26,ATM CASH,,02/12/26,500.00,,199500.00",
          "03/12/26,CHARGES,,03/12/26,10.00,0.00,199490.00",
          "STATEMENT SUMMARY :-",
          "Opening Balance,Dr Count,Cr Count,Debits,Credits,Closing Bal",
          "76543.50,2,1,510.00,123456.50,199490.00",
        ].join("\r\n"),
      ),
    ).toEqual([
      {
        date: "2026-12-01",
        description: "UPI-AARAV, FEES",
        reference: "0000412345678901",
        amount: "123456.5",
      },
    ]);
  });

  it("prefers the transaction date and reads headings with units", () => {
    expect(
      deposits(
        "S No.,Value Date,Transaction Date,Cheque Number,Transaction Remarks,Withdrawal Amount (INR ),Deposit Amount (INR ),Balance (INR )\n1,05/12/2026,04/12/2026,-,NEFT,0,1500.00,9000",
      ),
    ).toEqual([{ date: "2026-12-04", description: "NEFT", reference: "-", amount: "1500" }]);
  });

  it("reads one amount column with a type, short names and other separators", () => {
    expect(
      deposits(
        "Date;Description;Ref;Amount;Dr / Cr\n4 Dec 2026;Fee;U1;700.00;CR\n4 Dec 2026;Rent;U2;900;DR",
      ),
    ).toEqual([{ date: "2026-12-04", description: "Fee", reference: "U1", amount: "700" }]);
    expect(
      deposits("Tran Date\tCHQNO\tPARTICULARS\tDR\tCR\tBAL\n04-12-2026\t\tUPI\t\t70\t70"),
    ).toEqual([{ date: "2026-12-04", description: "UPI", reference: "", amount: "70" }]);
  });

  it("explains what is wrong", () => {
    expect(error("PK\u0003\u0004")).toContain("not a CSV");
    expect(error("a,b\n1,2")).toContain("No row with the headings");
    expect(error("Date,Amount\n01/12/2026,5")).toContain("which rows are deposits");
    expect(error("Date,Credit\n12/31/2026,5")).toContain("Row 2");
    expect(error("Date,Credit\n01/12/2026,five")).toContain("not an amount");
    expect(error("Date,Debit,Credit\n01/12/2026,5,")).toContain("no deposits");
  });
});

it("reads dates with the day first", () => {
  expect(parseBankDate("28-Dec-26")).toBe("2026-12-28");
  expect(parseBankDate("2026-12-28 10:15")).toBe("2026-12-28");
  expect(parseBankDate("31/02/2026")).toBeNull();
});

it("keeps quotes and line breaks inside a cell", () => {
  expect(parseCsv('a,"b ""c""\nd",e\n', ",")).toEqual([["a", 'b "c"\nd', "e"]]);
});
