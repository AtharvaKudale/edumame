"use client";

import { useId, useTransition } from "react";
import { toast } from "sonner";

import type { Field } from "@/components/forms/fields";
import { uploadFiles } from "@/components/forms/upload-files";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { saveAnswerFile } from "@/features/exams/actions";

type FileType = NonNullable<Parameters<typeof saveAnswerFile>[0]["file"]>["type"];
type AnswerFileProps = {
  attemptId: string;
  examQuestionId: string;
  folder: string;
  hasFile: boolean;
  isDisabled: boolean;
  onChange: (hasFile: boolean) => void;
};

/** A photo or PDF of an answer that the student wrote by hand. */
export function AnswerFile({
  attemptId,
  examQuestionId,
  folder,
  hasFile,
  isDisabled,
  onChange,
}: AnswerFileProps) {
  const inputId = useId();
  const [isPending, startTransition] = useTransition();

  function save(file: { path: string; type: FileType } | null) {
    return saveAnswerFile({ attemptId, examQuestionId, file }).then(
      ({ error }) => {
        if (error) toast.error(error);
        else onChange(file !== null);
      },
      () => {
        toast.error("Not saved. Check your connection and try again.");
      },
    );
  }

  function upload(input: HTMLInputElement) {
    const file = input.files?.[0];
    if (!file) return;
    startTransition(async () => {
      const field: Field = {
        type: "file",
        name: "answer",
        label: "Photo",
        bucket: "exam-answers",
        folder,
        accept: ["application/pdf", "image/png", "image/jpeg", "image/webp"],
        maxMegabytes: 10,
      };
      const formData = new FormData();
      formData.set("answer", file);
      const { answer: error } = await uploadFiles(formData, [field]);
      input.value = "";
      if (error) toast.error(error);
      else {
        await save({
          path: String(formData.get("answer_path")),
          type: formData.get("answer_type") as FileType,
        });
      }
    });
  }

  return (
    <div className="space-y-1.5">
      <Label htmlFor={inputId}>
        {hasFile ? "Replace your photo or PDF" : "Or add a photo or PDF of your handwritten answer"}
      </Label>
      <div className="flex flex-wrap items-center gap-2">
        <Input
          id={inputId}
          type="file"
          accept="application/pdf,image/png,image/jpeg,image/webp"
          className="max-w-xs"
          disabled={isDisabled || isPending}
          onChange={(event) => upload(event.currentTarget)}
        />
        {hasFile && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={isDisabled || isPending}
            onClick={() => startTransition(() => save(null))}
          >
            Remove file
          </Button>
        )}
        <span role="status" className="text-xs text-muted-foreground">
          {isPending ? "Uploading…" : hasFile && "File added"}
        </span>
      </div>
    </div>
  );
}
