"use client";

import { useRouter } from "next/navigation";
import { useMemo, useState, useTransition } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveAnswerSheet } from "@/features/exams/actions";
import { layoutSheets, OPTION_LETTERS, type SheetQuestion } from "@/features/exams/omr/layout";

const PHOTO_WIDTH = 1650;
const MAX_PAGES = 300;

type Sheet = {
  key: string;
  file: string;
  enrollmentId: string;
  page: number;
  answers: Record<string, number[]>;
  toCheck: string[];
  state: "ready" | "saved" | "duplicate";
};
type Problem = { key: string; file: string; text: string };
type SheetReaderProps = {
  examId: string;
  questions: readonly SheetQuestion[];
  students: readonly { enrollment_id: string; name: string }[];
};

/** Reads photos or a scanned PDF in the browser. The teacher checks the answers before they count. */
export function SheetReader({ examId, questions, students }: SheetReaderProps) {
  const router = useRouter();
  const pages = useMemo(() => layoutSheets(questions), [questions]);
  const names = useMemo(
    () => new Map(students.map(({ enrollment_id, name }) => [enrollment_id, name])),
    [students],
  );
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [problems, setProblems] = useState<Problem[]>([]);
  const [progress, setProgress] = useState<string>();
  const [isSaving, startSaving] = useTransition();

  async function read(files: File[]) {
    setProblems([]);
    const [{ readSheetPhoto }, { renderPages }] = await Promise.all([
      import("@/features/exams/omr/read-sheet"),
      import("@/lib/pdf"),
    ]);
    for (const [index, file] of files.entries()) {
      setProgress(`Reading ${index + 1} of ${files.length}: ${file.name}`);
      const fail = (text: string, part = "") =>
        setProblems((current) => [
          ...current,
          { key: crypto.randomUUID(), file: `${file.name}${part}`, text },
        ]);
      try {
        let at = 0;
        for await (const { canvas, count } of renderPages(file, {
          width: PHOTO_WIDTH,
          maxPages: MAX_PAGES,
        })) {
          at++;
          const part = count > 1 ? `, page ${at}` : "";
          const picture = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height);
          // Lets the page show how far the reading is.
          await new Promise((resolve) => setTimeout(resolve));
          const result = readSheetPhoto(picture, (code) =>
            code.examId === examId && names.has(code.enrollmentId)
              ? (pages[code.page - 1] ?? null)
              : null,
          );
          if (result.error !== undefined) {
            const name = result.code && names.get(result.code.enrollmentId);
            fail(result.error, name ? `${part} (${name})` : part);
            continue;
          }
          const { code, rows } = result;
          const kinds = new Map(questions.map(({ id, kind }) => [id, kind]));
          const sheet: Sheet = {
            key: `${code.enrollmentId}/${code.page}`,
            file: `${file.name}${part}`,
            enrollmentId: code.enrollmentId,
            page: code.page,
            answers: Object.fromEntries(rows.map(({ questionId, filled }) => [questionId, filled])),
            toCheck: rows
              .filter(
                ({ questionId, filled, isDoubtful }) =>
                  isDoubtful ||
                  filled.length === 0 ||
                  (filled.length > 1 && kinds.get(questionId) !== "multiple"),
              )
              .map(({ questionId }) => questionId),
            state: "ready",
          };
          // A newer photo of the same sheet takes the place of the older one.
          setSheets((current) => [...current.filter(({ key }) => key !== sheet.key), sheet]);
        }
      } catch {
        fail("The file cannot be opened. Use a JPEG, PNG or PDF.");
      }
    }
    setProgress(undefined);
  }

  const update = (key: string, change: Partial<Sheet>) =>
    setSheets((current) =>
      current.map((sheet) => (sheet.key === key ? { ...sheet, ...change } : sheet)),
    );

  function save(chosen: Sheet[], replace: boolean) {
    startSaving(async () => {
      let saved = 0;
      for (const sheet of chosen) {
        const result = await saveAnswerSheet({
          examId,
          enrollmentId: sheet.enrollmentId,
          answers: sheet.answers,
          replace,
        }).catch(() => ({ error: "No connection. Try again.", isDuplicate: false }));
        if (!result.error) {
          saved++;
          update(sheet.key, { state: "saved" });
        } else if (result.isDuplicate) update(sheet.key, { state: "duplicate" });
        else {
          toast.error(`${names.get(sheet.enrollmentId)}: ${result.error}`);
          break;
        }
      }
      if (saved > 0) toast.success(`${saved} ${saved === 1 ? "sheet" : "sheets"} saved`);
      router.refresh();
    });
  }

  const ready = sheets.filter(({ state }) => state === "ready");

  return (
    <div className="space-y-4 text-sm">
      <div className="max-w-md space-y-1.5">
        <Label htmlFor="sheet-files">Photos or scanned PDF</Label>
        <Input
          id="sheet-files"
          type="file"
          multiple
          accept="image/jpeg,image/png,image/webp,application/pdf"
          disabled={progress !== undefined || isSaving}
          onChange={(event) => {
            const input = event.currentTarget;
            void read([...(input.files ?? [])]).finally(() => {
              input.value = "";
              setProgress(undefined);
            });
          }}
        />
        <p className="text-xs text-muted-foreground">
          Lay the sheet flat, with all four black squares in the picture and no shadow on it.
        </p>
      </div>
      <p role="status">{progress}</p>
      {problems.length > 0 && (
        <ul role="alert" className="space-y-1 text-destructive">
          {problems.map(({ key, file, text }) => (
            <li key={key}>
              {file}: {text}
            </li>
          ))}
        </ul>
      )}
      {sheets.length > 0 && (
        <>
          <ul className="divide-y rounded-md border">
            {sheets.map((sheet) => (
              <SheetItem
                key={sheet.key}
                sheet={sheet}
                name={names.get(sheet.enrollmentId) ?? "Student"}
                pageCount={pages.length}
                rows={pages[sheet.page - 1]!.map(({ question }) => question)}
                isDisabled={isSaving || sheet.state === "saved"}
                onChange={(answers) => update(sheet.key, { answers })}
                onReplace={() => save([sheet], true)}
              />
            ))}
          </ul>
          {ready.length > 0 && (
            <Button
              disabled={isSaving || progress !== undefined}
              onClick={() => save(ready, false)}
            >
              Save {ready.length} {ready.length === 1 ? "sheet" : "sheets"}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

type SheetItemProps = {
  sheet: Sheet;
  name: string;
  pageCount: number;
  rows: readonly SheetQuestion[];
  isDisabled: boolean;
  onChange: (answers: Sheet["answers"]) => void;
  onReplace: () => void;
};

function SheetItem({
  sheet,
  name,
  pageCount,
  rows,
  isDisabled,
  onChange,
  onReplace,
}: SheetItemProps) {
  const answered = Object.values(sheet.answers).filter((filled) => filled.length > 0).length;
  const toCheck = rows.filter(({ id }) => sheet.toCheck.includes(id));
  const others = rows.filter(({ id }) => !sheet.toCheck.includes(id));
  const list = (items: readonly SheetQuestion[]) => (
    <ul className="grid gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3">
      {items.map((question) => {
        const filled = sheet.answers[question.id] ?? [];
        return (
          <li key={question.id} className="flex items-center gap-1">
            <span className="w-8 text-right tabular-nums">{question.number}.</span>
            {Array.from({ length: question.options }, (_, index) => {
              const option = index + 1;
              const isFilled = filled.includes(option);
              const letter = question.kind === "true_false" ? "TF"[index]! : OPTION_LETTERS[index]!;
              return (
                <button
                  key={option}
                  type="button"
                  disabled={isDisabled}
                  aria-pressed={isFilled}
                  aria-label={`${name}, question ${question.number}, ${letter}`}
                  className="size-7 rounded-full border text-xs aria-pressed:bg-primary aria-pressed:text-primary-foreground"
                  onClick={() =>
                    onChange({
                      ...sheet.answers,
                      [question.id]: isFilled
                        ? filled.filter((other) => other !== option)
                        : [...filled, option].sort((a, b) => a - b),
                    })
                  }
                >
                  {letter}
                </button>
              );
            })}
          </li>
        );
      })}
    </ul>
  );

  return (
    <li className="space-y-3 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p>
          <strong>{name}</strong>
          {pageCount > 1 && `, page ${sheet.page}`}: {answered} of {rows.length} answered
          <span className="block text-xs text-muted-foreground">{sheet.file}</span>
        </p>
        {sheet.state === "saved" && <span className="text-muted-foreground">Saved</span>}
        {sheet.state === "duplicate" && (
          <span className="flex items-center gap-2">
            Read before.
            <Button size="sm" variant="outline" disabled={isDisabled} onClick={onReplace}>
              Replace the old answers
            </Button>
          </span>
        )}
      </div>
      {toCheck.length > 0 && sheet.state !== "saved" && (
        <div className="space-y-2">
          <p className="font-medium">Please check: empty, unclear or more than one circle</p>
          {list(toCheck)}
        </div>
      )}
      {others.length > 0 && (
        <details>
          <summary className="cursor-pointer">Show the other answers</summary>
          <div className="mt-2">{list(others)}</div>
        </details>
      )}
    </li>
  );
}
