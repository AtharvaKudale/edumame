/** Reads the deposits from a bank's CSV statement. The columns and dates differ from bank to bank. */
export type Deposit = { date: string; description: string; reference: string; amount: string };
type Result = { deposits: Deposit[] } | { error: string };

const HEADERS = {
  date: [
    "transaction date",
    "txn date",
    "tran date",
    "trans date",
    "date",
    "value date",
    "value dt",
  ],
  description: [
    "description",
    "narration",
    "particulars",
    "transaction remarks",
    "remarks",
    "details",
  ],
  reference: ["ref no", "reference", "chq", "cheque", "utr", "transaction id", "ref"],
  credit: ["deposit", "credit", "cr"],
  amount: ["amount", "transaction amount"],
  type: ["dr cr", "cr dr", "type", "debit credit"],
} as const;
type Column = keyof typeof HEADERS;

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];
const DATE = /^(\d{1,2})[-/. ](\d{1,2}|[a-z]{3,9})[-/. ,]+(\d{4}|\d{2})(?!\d)/i;
const ISO = /^(\d{4})-(\d{2})-(\d{2})/;

/** Splits CSV text into rows. Quoted cells may hold separators, quotes and line breaks. */
export function parseCsv(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let isQuoted = false;
  for (let i = 0; i < text.length; i++) {
    const char = text[i]!;
    if (isQuoted) {
      if (char !== '"') cell += char;
      else if (text[i + 1] === '"') cell += text[i++];
      else isQuoted = false;
    } else if (char === '"' && cell.trim() === "") {
      cell = "";
      isQuoted = true;
    } else if (char === separator) {
      row.push(cell.trim());
      cell = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[i + 1] === "\n") i++;
      rows.push([...row, cell.trim()]);
      row = [];
      cell = "";
    } else cell += char;
  }
  if (cell !== "" || row.length > 0) rows.push([...row, cell.trim()]);
  return rows;
}

/** Day first, as Indian banks write it. Returns null when the date does not exist. */
export function parseBankDate(value: string): string | null {
  const iso = ISO.exec(value);
  const match = iso ? [value, iso[3]!, iso[2]!, iso[1]!] : DATE.exec(value);
  if (!match) return null;
  const month = /^\d/.test(match[2]!)
    ? Number(match[2])
    : MONTHS.indexOf(match[2]!.slice(0, 3).toLowerCase()) + 1;
  const year = Number(match[3]) + (match[3]!.length === 2 ? 2000 : 0);
  const day = Number(match[1]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (month < 1 || date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return date.toISOString().slice(0, 10);
}

/** "1,23,456.5 Cr" becomes "123456.5". Returns null for an empty, zero or unreadable amount. */
function parseAmount(value: string): string | null {
  const text = value.replace(/[,\s₹]|INR|Rs\.?|\(?CR\)?\.?$/gi, "");
  return /^\d{1,10}(\.\d{1,2}0*)?$/.test(text) && Number(text) > 0
    ? String(Math.round(Number(text) * 100) / 100)
    : null;
}

const words = (value: string) =>
  value
    .toLowerCase()
    .replace(/[^a-z]+/g, " ")
    .trim();

function findColumns(row: readonly string[]): Partial<Record<Column, number>> {
  const names = row.map(words);
  const columns: Partial<Record<Column, number>> = {};
  for (const column of Object.keys(HEADERS) as Column[]) {
    for (const wanted of HEADERS[column]) {
      const index = names.findIndex((name) =>
        // "Dr / Cr" is a type column and "Credit" may be part of "Debit/Credit".
        column === "credit"
          ? new RegExp(`^${wanted}\\b`).test(name) && !/\bdr\b|debit/.test(name)
          : new RegExp(`\\b${wanted}\\b`).test(name) &&
            !(column === "amount" && /withdrawal|debit|deposit|credit|balance/.test(name)),
      );
      if (index >= 0) {
        columns[column] = index;
        break;
      }
    }
  }
  return columns;
}

export function readBankCsv(input: string): Result {
  const text = input.replace(/^\uFEFF/, "");
  if (text.includes("\0") || text.startsWith("PK")) {
    return { error: "This is not a CSV file. Open the statement and save it as CSV first." };
  }
  for (const separator of [",", ";", "\t", "|"]) {
    const rows = parseCsv(text, separator);
    const start = rows.findIndex((row) => {
      const { date, credit, amount } = findColumns(row);
      const value = credit ?? amount;
      // With the wrong separator, one cell holds every heading.
      return date !== undefined && value !== undefined && date !== value;
    });
    if (start >= 0) return readRows(rows, start);
  }
  return { error: "No row with the headings Date and Deposit, Credit or Amount was found." };
}

function readRows(rows: readonly string[][], start: number): Result {
  const columns = findColumns(rows[start]!);
  if (columns.credit === undefined && columns.type === undefined) {
    return {
      error: "The file has one Amount column, but no column that says which rows are deposits.",
    };
  }
  const deposits: Deposit[] = [];
  for (const [offset, row] of rows.slice(start + 1).entries()) {
    const cell = (column: Column) =>
      columns[column] === undefined ? "" : (row[columns[column]] ?? "");
    const isDebit = columns.credit === undefined && !/^c/i.test(cell("type"));
    const raw = columns.credit === undefined ? cell("amount") : cell("credit");
    // Withdrawals, opening balances and totals at the end have no date or no deposit.
    if (isDebit || !(DATE.test(cell("date")) || ISO.test(cell("date")))) continue;
    if (raw === "" || /^[-0.,\s]*$/.test(raw)) continue;
    const date = parseBankDate(cell("date"));
    const amount = parseAmount(raw);
    const line = start + offset + 2;
    if (!date)
      return { error: `Row ${line}: "${cell("date")}" is not a date. Use day/month/year.` };
    if (!amount) return { error: `Row ${line}: "${raw}" is not an amount.` };
    deposits.push({
      date,
      amount,
      description: cell("description").replace(/\s+/g, " ").slice(0, 500),
      reference: cell("reference").slice(0, 80),
    });
  }
  return deposits.length > 0 ? { deposits } : { error: "The file has no deposits." };
}
