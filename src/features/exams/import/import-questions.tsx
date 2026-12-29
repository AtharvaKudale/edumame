"use client";

import { useState } from "react";

import { ActionForm } from "@/components/forms/action-form";
import { Section } from "@/components/shared/details";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { importQuestions } from "@/features/exams/actions";
import type { ImportRow } from "@/features/exams/import/parse-questions";
import { DIFFICULTIES, IMPORT_LIMIT, QUESTION_KINDS } from "@/features/exams/values";

const TEMPLATE = [
  "Question,Option A,Option B,Option C,Option D,Answer,Marks,Topic,Difficulty,Type,Explanation",
  '"What is 7 x 8?",54,56,58,64,B,1,Arithmetic,easy,single,"7 x 8 = 56"',
  '"Which are prime?",2,3,4,9,"A, B",2,Numbers,medium,multiple,',
  '"Zero is an even number.",,,,,True,1,Numbers,easy,true or false,',
  '"State the Pythagoras theorem.",,,,,"a² + b² = c² in a right triangle",3,Geometry,medium,short,',
].join("\r\n");

const EXAMPLE = `1. What is 7 x 8?
A) 54
B) 56
C) 58
Answer: B
Marks: 1
Topic: Arithmetic
Difficulty: easy

2. State the Pythagoras theorem.
Answer: a² + b² = c² in a right triangle
Marks: 3`;

function downloadTemplate() {
  const url = URL.createObjectURL(new Blob(["\ufeff", TEMPLATE], { type: "text/csv" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "questions-template.csv";
  link.click();
  URL.revokeObjectURL(url);
}

export function ImportQuestions({ bankId }: { bankId: string }) {
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [isReading, setIsReading] = useState(false);

  async function read(file: File | undefined) {
    setRows([]);
    setError(null);
    if (!file) return;
    setIsReading(true);
    const { readQuestionFile, ImportError } = await import("@/features/exams/import/read-file");
    try {
      const found = await readQuestionFile(file);
      if (found.length > IMPORT_LIMIT) {
        setError(`The file has ${found.length} questions. Split it into files of ${IMPORT_LIMIT}.`);
      } else setRows(found);
    } catch (problem) {
      setError(problem instanceof ImportError ? problem.message : "The file cannot be read.");
    } finally {
      setIsReading(false);
    }
  }

  const questions = rows.flatMap(({ question }) => (question ? [question] : []));
  const problems = rows.length - questions.length;

  return (
    <>
      <Section
        title="1. Choose the file"
        actions={
          <Button size="sm" variant="outline" onClick={downloadTemplate}>
            Download Excel template
          </Button>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="max-w-md space-y-1.5">
            <Label htmlFor="question-file">Excel, Word, PDF, CSV or text file</Label>
            <Input
              id="question-file"
              type="file"
              accept=".xlsx,.docx,.pdf,.csv,.txt"
              disabled={isReading}
              onChange={(event) => void read(event.target.files?.[0])}
            />
          </div>
          {isReading && <p role="status">Reading the file…</p>}
          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <details>
            <summary className="cursor-pointer font-medium">
              How a Word or PDF file must look
            </summary>
            <pre className="mt-2 overflow-x-auto rounded-md bg-muted p-3 text-xs">{EXAMPLE}</pre>
            <p className="mt-2 text-muted-foreground">
              Number every question. Marks, topic and difficulty are optional. Pictures and scanned
              pages are not read. Add a picture afterwards with Edit.
            </p>
          </details>
        </div>
      </Section>
      {rows.length > 0 && (
        <Section title="2. Check and import">
          <div className="space-y-4 text-sm">
            <p role="status">
              {questions.length} of {rows.length} questions are ready.
              {problems > 0 && ` ${problems} will be left out. Correct them in the file.`}
            </p>
            <ol className="max-h-[32rem] divide-y overflow-y-auto rounded-md border">
              {rows.map((row) => (
                <li key={row.number} className="space-y-1 p-3">
                  <p className="whitespace-pre-wrap">
                    {row.number}. {row.prompt}
                  </p>
                  {row.question ? (
                    <>
                      {row.question.options.length > 1 && (
                        <ul className="text-xs text-muted-foreground">
                          {row.question.options.map((option) => (
                            <li key={option.body}>
                              {option.is_correct ? "✓ " : "– "}
                              {option.body}
                              {option.is_correct && <span className="sr-only"> (correct)</span>}
                            </li>
                          ))}
                        </ul>
                      )}
                      <p className="text-xs text-muted-foreground">
                        {[
                          QUESTION_KINDS[row.question.kind],
                          row.question.kind === "true_false" &&
                            `answer ${row.question.options[0]!.is_correct ? "true" : "false"}`,
                          `${row.question.marks} marks`,
                          DIFFICULTIES[row.question.difficulty],
                          row.question.topic,
                        ]
                          .filter(Boolean)
                          .join(", ")}
                      </p>
                    </>
                  ) : (
                    <p className="text-destructive">Left out: {row.error}</p>
                  )}
                </li>
              ))}
            </ol>
            {questions.length > 0 && (
              <ActionForm
                key={JSON.stringify(questions)}
                action={importQuestions}
                submitLabel={`Import ${questions.length} questions`}
                fields={[
                  { type: "hidden", name: "bank_id", value: bankId },
                  { type: "hidden", name: "questions", value: JSON.stringify(questions) },
                ]}
              />
            )}
          </div>
        </Section>
      )}
    </>
  );
}
