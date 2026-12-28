import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";

import { parseQuestionRows, parseQuestionText } from "@/features/exams/import/parse-questions";
import { readDocument, readQuestionFile, readSheet } from "@/features/exams/import/read-file";

const correct = (row: { question?: { options: { body: string; is_correct: boolean }[] } }) =>
  row.question?.options.filter(({ is_correct }) => is_correct).map(({ body }) => body);
const zip = (files: Record<string, string>) =>
  zipSync(Object.fromEntries(Object.entries(files).map(([name, xml]) => [name, strToU8(xml)])));
const toFile = (name: string, bytes: Uint8Array | string) =>
  // jsdom's File has no arrayBuffer.
  ({
    name,
    size: bytes.length,
    arrayBuffer: async () =>
      Uint8Array.from(typeof bytes === "string" ? strToU8(bytes) : bytes).buffer,
  }) as unknown as File;

describe("parseQuestionText", () => {
  it("reads questions with options, an answer and details", () => {
    const rows = parseQuestionText(
      [
        "Unit test 1",
        "1. What is 7 x 8?",
        "Give a number.",
        "A) 54",
        "B) 56",
        "(c) 58",
        "Answer: B",
        "Marks: 2",
        "Topic: Tables",
        "Difficulty: Easy",
        "Q2) Which are prime?",
        "a. 2 b. 3 c. 4",
        "Ans: a and b",
      ].join("\n"),
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]!.question).toMatchObject({
      kind: "single",
      prompt: "What is 7 x 8?\nGive a number.",
      marks: 2,
      topic: "Tables",
      difficulty: "easy",
    });
    expect(correct(rows[0]!)).toEqual(["56"]);
    expect(rows[1]!.question).toMatchObject({ kind: "multiple", marks: 1, difficulty: "medium" });
    expect(correct(rows[1]!)).toEqual(["2", "3"]);
  });

  it("reads true or false and written questions", () => {
    const rows = parseQuestionText(
      "1. Zero is even.\nAnswer: True\n2. Prove it.\nMarks: 5\n3. State it.\nAnswer: It is\nso\n4. Is it?\nA) True\nB) False\nAnswer: B",
    );
    expect(rows.map(({ question }) => question?.kind)).toEqual([
      "true_false",
      "long",
      "short",
      "true_false",
    ]);
    expect(rows[2]!.question?.model_answer).toBe("It is\nso");
    expect(rows[3]!.question?.options).toEqual([{ body: "True", is_correct: false }]);
  });

  it("takes a star as the mark of the correct option", () => {
    const rows = parseQuestionText("1. Pick\n*A) yes\nB) no");
    expect(correct(rows[0]!)).toEqual(["yes"]);
  });

  it("keeps decimals and years in the text of a question", () => {
    const rows = parseQuestionText("1. Add these\n2.5 and 1.5\nAnswer: 4");
    expect(rows).toHaveLength(1);
    expect(rows[0]!.prompt).toBe("Add these\n2.5 and 1.5");
  });

  it("says why a question cannot be imported", () => {
    const error = (text: string) => parseQuestionText(text)[0]?.error;
    expect(error("1. Pick\nA) 1\nB) 2")).toBe("The correct answer is missing");
    expect(error("1. Pick\nA) 1\nB) 2\nAnswer: D")).toBe('The answer "D" does not match an option');
    expect(error("1. Pick\nA) 1\nAnswer: A")).toBe("Give between 2 and 10 options");
    expect(error("1. Pick\nA) 1\nB) 1\nAnswer: A")).toBe("Two options are the same");
    expect(error("1. Pick\nMarks: many")).toBe('"many" is not a number of marks');
    expect(error("1. Pick\nLevel: tough")).toMatch(/not easy, medium or hard/);
  });
});

describe("parseQuestionRows", () => {
  it("finds the columns by their headings", () => {
    const rows = parseQuestionRows([
      ["Class 11"],
      ["Topic", "Question", "Option A", "Option B", "Option C", "Correct answer", "Marks", "Level"],
      ["Sums", "2 + 2?", "3", "4", "", "4", "1", "HARD"],
      ["", "", "", "", "", "", "", ""],
      ["Sums", "3 + 3?", "5", "6", "7", "2", "", ""],
    ])!;
    expect(rows).toHaveLength(2);
    expect(correct(rows[0]!)).toEqual(["4"]);
    expect(rows[0]!.question?.difficulty).toBe("hard");
    expect(correct(rows[1]!)).toEqual(["6"]);
  });

  it("refuses a sheet without a heading row", () => {
    expect(parseQuestionRows([["a", "b"]])).toBeNull();
  });
});

describe("Office files", () => {
  const sheet = zip({
    "xl/workbook.xml": `<workbook xmlns="m" xmlns:r="r"><sheets><sheet name="Q" sheetId="1" r:id="rId7"/></sheets></workbook>`,
    "xl/_rels/workbook.xml.rels": `<Relationships><Relationship Id="rId7" Target="worksheets/sheet3.xml"/></Relationships>`,
    "xl/sharedStrings.xml": `<sst><si><t>Question</t></si><si><r><t>Is it </t></r><r><t>true?</t></r></si></sst>`,
    "xl/worksheets/sheet3.xml": `<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="C1" t="inlineStr"><is><t>Answer</t></is></c></row><row r="2"><c r="A2" t="s"><v>1</v></c><c r="C2" t="b"><v>1</v></c></row></sheetData></worksheet>`,
  });

  it("reads the first sheet with gaps, shared text and booleans", async () => {
    expect(readSheet(sheet)).toEqual([
      ["Question", "", "Answer"],
      ["Is it true?", "", "TRUE"],
    ]);
    expect((await readQuestionFile(toFile("q.xlsx", sheet)))[0]!.question?.kind).toBe("true_false");
  });

  it("writes out the numbers and letters of Word lists", () => {
    const item = (list: number, level: number, text: string) =>
      `<w:p><w:pPr><w:numPr><w:ilvl w:val="${level}"/><w:numId w:val="${list}"/></w:numPr></w:pPr><w:r><w:t>${text}</w:t></w:r></w:p>`;
    const text = readDocument(
      zip({
        "word/numbering.xml": `<w:numbering xmlns:w="w"><w:abstractNum w:abstractNumId="0"><w:lvl w:ilvl="0"><w:numFmt w:val="decimal"/></w:lvl><w:lvl w:ilvl="1"><w:numFmt w:val="lowerLetter"/></w:lvl></w:abstractNum><w:num w:numId="4"><w:abstractNumId w:val="0"/></w:num></w:numbering>`,
        "word/document.xml": `<w:document xmlns:w="w"><w:body>${item(4, 0, "Two plus two?")}${item(4, 1, "3")}${item(4, 1, "4")}<w:p><w:r><w:t>Answer: B</w:t></w:r></w:p>${item(4, 0, "Next")}</w:body></w:document>`,
      }),
    );
    expect(text).toBe("1. Two plus two?\nA) 3\nB) 4\nAnswer: B\n2. Next");
  });

  it("explains files that cannot be read", async () => {
    await expect(readQuestionFile(toFile("a.xlsx", "no zip"))).rejects.toThrow(/damaged/);
    await expect(readQuestionFile(toFile("a.doc", "x"))).rejects.toThrow(/\.docx/);
    await expect(readQuestionFile(toFile("a.png", "x"))).rejects.toThrow(/Excel, Word, PDF/);
    await expect(readQuestionFile(toFile("a.txt", "no questions"))).rejects.toThrow(/No numbered/);
  });
});
