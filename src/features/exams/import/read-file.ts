import { strFromU8, unzipSync } from "fflate";

import {
  LETTERS,
  parseQuestionRows,
  parseQuestionText,
  type ImportRow,
} from "@/features/exams/import/parse-questions";
import { parseCsv } from "@/features/finance/bank-csv";
import { openPdf } from "@/lib/pdf";

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PART_BYTES = 30 * 1024 * 1024;
const MAX_PAGES = 200;

export class ImportError extends Error {}

/** Opens the named parts of an Office file, which is a zip of XML files. */
function openOffice(bytes: Uint8Array, isWanted: (name: string) => boolean) {
  try {
    const files = unzipSync(bytes, {
      filter: ({ name, originalSize }) => {
        if (!isWanted(name)) return false;
        if (originalSize > MAX_PART_BYTES) throw new ImportError("The file is too large.");
        return true;
      },
    });
    return (name: string) => {
      const file = files[name];
      return file ? new DOMParser().parseFromString(strFromU8(file), "application/xml") : null;
    };
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError("The file is damaged or has a password.");
  }
}

const all = (node: Document | Element, name: string) => [...node.getElementsByTagNameNS("*", name)];
const attribute = (node: Element | undefined, name: string) =>
  node?.getAttribute(name) ?? node?.getAttribute(`w:${name}`) ?? null;

function columnIndex(reference: string) {
  const letters = /^[A-Z]+/.exec(reference)?.[0] ?? "A";
  return [...letters].reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

/** The cells of the first sheet as text. */
export function readSheet(bytes: Uint8Array): string[][] {
  const open = openOffice(bytes, (name) =>
    /^xl\/(workbook\.xml|_rels\/workbook\.xml\.rels|sharedStrings\.xml|worksheets\/[^/]+\.xml)$/.test(
      name,
    ),
  );
  const first = all(open("xl/workbook.xml") ?? new Document(), "sheet")[0];
  const relation = [...(first?.attributes ?? [])].find(({ localName, prefix }) => {
    return localName === "id" && prefix !== null;
  })?.value;
  const target = all(open("xl/_rels/workbook.xml.rels") ?? new Document(), "Relationship")
    .find((node) => node.getAttribute("Id") === relation)
    ?.getAttribute("Target")
    ?.replace(/^\/?(xl\/)?/, "");
  const sheet = open(`xl/${target ?? "worksheets/sheet1.xml"}`);
  if (!sheet) throw new ImportError("The file has no sheet that can be read.");
  const joined = (node: Element) =>
    all(node, "t")
      .filter((part) => part.parentElement?.localName !== "rPh")
      .map((part) => part.textContent)
      .join("");
  const shared = open("xl/sharedStrings.xml");
  const strings = shared ? all(shared, "si").map(joined) : [];
  return all(sheet, "row").map((row) => {
    const cells: string[] = [];
    for (const cell of all(row, "c")) {
      const at = columnIndex(cell.getAttribute("r") ?? "A");
      const type = cell.getAttribute("t");
      const value = all(cell, "v")[0]?.textContent ?? "";
      const text =
        type === "s"
          ? (strings[Number(value)] ?? "")
          : type === "inlineStr"
            ? joined(cell)
            : type === "b"
              ? value === "1"
                ? "TRUE"
                : "FALSE"
              : value;
      if (at < 100) cells[at] = text;
    }
    return Array.from(cells, (cell) => cell ?? "");
  });
}

/** The paragraphs of a Word file. Numbers and letters that Word adds by itself are written out. */
export function readDocument(bytes: Uint8Array): string {
  const open = openOffice(bytes, (name) => /^word\/(document|numbering)\.xml$/.test(name));
  const document = open("word/document.xml");
  if (!document) throw new ImportError("The file is not a Word document.");
  const numbering = open("word/numbering.xml");
  const formats = new Map<string, string>();
  if (numbering) {
    const abstract = new Map(
      all(numbering, "abstractNum").map((node) => [attribute(node, "abstractNumId"), node]),
    );
    for (const node of all(numbering, "num")) {
      const levels = abstract.get(attribute(all(node, "abstractNumId")[0], "val"));
      for (const level of levels ? all(levels, "lvl") : []) {
        const key = `${attribute(node, "numId")}/${attribute(level, "ilvl")}`;
        formats.set(key, attribute(all(level, "numFmt")[0], "val") ?? "");
      }
    }
  }
  let question = 0;
  let option = 0;
  return all(document, "p")
    .map((paragraph) => {
      const text = all(paragraph, "*")
        .map(({ localName, textContent }) => {
          if (localName === "t") return textContent;
          return localName === "br" || localName === "cr" ? "\n" : localName === "tab" ? "\t" : "";
        })
        .join("");
      const list = all(paragraph, "numPr")[0];
      if (!list || !text.trim()) return text;
      const key = `${attribute(all(list, "numId")[0], "val")}/${attribute(all(list, "ilvl")[0], "val") ?? "0"}`;
      const format = formats.get(key) ?? "";
      if (/^decimal/.test(format)) {
        option = 0;
        return `${++question}. ${text}`;
      }
      if (/Letter$/.test(format)) return `${LETTERS[option++] ?? ""}) ${text}`;
      return text;
    })
    .join("\n");
}

async function readPdf(bytes: Uint8Array): Promise<string> {
  const task = await openPdf(bytes);
  try {
    const document = await task.promise;
    if (document.numPages > MAX_PAGES) {
      throw new ImportError(`Use a PDF with at most ${MAX_PAGES} pages.`);
    }
    const pages: string[] = [];
    for (let number = 1; number <= document.numPages; number++) {
      const { items } = await (await document.getPage(number)).getTextContent();
      let page = "";
      let height: number | null = null;
      for (const item of items) {
        if (!("str" in item)) continue;
        const y: number = item.transform[5];
        // Some files do not mark the end of a line, so a new height counts as one too.
        if (
          height !== null &&
          item.str.trim() &&
          Math.abs(y - height) > 4 &&
          !page.endsWith("\n")
        ) {
          page += "\n";
        }
        page += item.str + (item.hasEOL ? "\n" : "");
        if (item.str.trim()) height = y;
      }
      pages.push(page);
    }
    return pages.join("\n");
  } catch (error) {
    if (error instanceof ImportError) throw error;
    throw new ImportError("The PDF is damaged or has a password.");
  } finally {
    await task.destroy();
  }
}

/** Reads the questions in the browser. Nothing is stored until the person confirms the list. */
export async function readQuestionFile(file: File): Promise<ImportRow[]> {
  if (file.size > MAX_BYTES) throw new ImportError("Use a file of at most 10 MB.");
  const bytes = new Uint8Array(await file.arrayBuffer());
  const extension = file.name.split(".").at(-1)?.toLowerCase();
  let rows: ImportRow[] | null;
  if (extension === "xlsx" || extension === "csv") {
    rows = parseQuestionRows(
      extension === "xlsx"
        ? readSheet(bytes)
        : parseCsv(new TextDecoder().decode(bytes).replace(/^\ufeff/, ""), ","),
    );
    if (!rows) throw new ImportError('The first sheet needs a heading row with "Question".');
  } else if (extension === "docx") rows = parseQuestionText(readDocument(bytes));
  else if (extension === "pdf") {
    const text = await readPdf(bytes);
    if (!text.trim()) {
      throw new ImportError("This PDF holds pictures of text. Use the Word or Excel file instead.");
    }
    rows = parseQuestionText(text);
  } else if (extension === "txt") rows = parseQuestionText(new TextDecoder().decode(bytes));
  else {
    throw new ImportError(
      extension === "xls" || extension === "doc"
        ? `Save the .${extension} file as .${extension}x first.`
        : "Use an Excel, Word, PDF, CSV or text file.",
    );
  }
  if (rows.length === 0) {
    throw new ImportError("No numbered questions were found. Compare the file with the example.");
  }
  return rows;
}
