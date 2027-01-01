"use client";

import { useId } from "react";

import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type Option = { value: string; label: string };

type Shared = { name: string; label: string; required?: boolean; hint?: string; wide?: boolean };

export type Field =
  | { type: "hidden"; name: string; value: string }
  | (Shared & {
      type:
        | "text"
        | "email"
        | "tel"
        | "password"
        | "date"
        | "time"
        | "datetime-local"
        | "number"
        | "amount"
        | "url";
      defaultValue?: string | number | null;
      placeholder?: string;
      autoComplete?: string;
      min?: number | string;
      max?: number | string;
    })
  | (Shared & { type: "textarea"; defaultValue?: string | null; rows?: number })
  | (Shared & {
      type: "select";
      options: readonly Option[];
      defaultValue?: string | null;
      emptyLabel?: string;
    })
  | (Shared & { type: "checkbox"; defaultChecked?: boolean })
  | (Shared & { type: "checkboxes"; options: readonly Option[]; defaultValues?: readonly string[] })
  | (Shared & { type: "file" } & UploadTarget)
  /** A small text file. The action receives its text, and its name as name_name. */
  | (Shared & { type: "csv" });

/**
 * The browser sends the file straight to Supabase Storage, where the bucket's
 * policies and limits apply. The action receives name_path, name_type,
 * name_size and name_name instead of the file.
 */
export type UploadTarget = {
  bucket:
    | "institute-assets"
    | "student-documents"
    | "learning"
    | "submissions"
    | "recruitment"
    | "discussions"
    | "questions"
    | "exam-answers";
  folder: string;
  accept: readonly string[];
  maxMegabytes: number;
};

/**
 * A saved choice can be gone from the options, for example an archived course or a person who
 * left. It stays in the form, so that saving another field does not remove it.
 */
const withSaved = (
  options: readonly Option[],
  saved: readonly string[] = [],
): readonly Option[] => [
  ...options,
  ...saved
    .filter((value) => value && !options.some((option) => option.value === value))
    .map((value) => ({ value, label: "Saved choice, no longer offered" })),
];

export function FormField({ field, error }: { field: Field; error?: string }) {
  const id = useId();
  if (field.type === "hidden") return <input type="hidden" name={field.name} value={field.value} />;

  const { name, label, required, hint, wide } = field;
  const hintId = hint ? `${id}-hint` : undefined;
  const errorId = error ? `${id}-error` : undefined;
  const shared = {
    id,
    name,
    required,
    "aria-invalid": error ? true : undefined,
    "aria-describedby": [hintId, errorId].filter(Boolean).join(" ") || undefined,
  };

  const notes = (
    <>
      {hint && (
        <p id={hintId} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </>
  );

  if (field.type === "checkbox") {
    return (
      <div className="space-y-1.5 sm:col-span-2">
        <div className="flex items-center gap-2">
          <Checkbox {...shared} defaultChecked={field.defaultChecked} />
          <Label htmlFor={id}>{label}</Label>
        </div>
        {notes}
      </div>
    );
  }

  if (field.type === "checkboxes") {
    return (
      <fieldset className="space-y-2 sm:col-span-2" aria-describedby={shared["aria-describedby"]}>
        <legend className="mb-2 text-sm font-medium">{label}</legend>
        <div className="grid max-h-56 gap-2 overflow-y-auto sm:grid-cols-2">
          {withSaved(field.options, field.defaultValues).map((option) => (
            <div key={option.value} className="flex items-center gap-2">
              <Checkbox
                id={`${id}-${option.value}`}
                name={`${name}[]`}
                value={option.value}
                defaultChecked={field.defaultValues?.includes(option.value)}
              />
              <Label htmlFor={`${id}-${option.value}`} className="font-normal">
                {option.label}
              </Label>
            </div>
          ))}
        </div>
        {notes}
      </fieldset>
    );
  }

  const isWide = wide || field.type === "textarea" || field.type === "file" || field.type === "csv";
  return (
    <div className={cn("space-y-1.5", isWide && "sm:col-span-2")}>
      <Label htmlFor={id}>
        {label}
        {!required && <span className="font-normal text-muted-foreground">(optional)</span>}
      </Label>
      {field.type === "textarea" ? (
        <Textarea {...shared} defaultValue={field.defaultValue ?? ""} rows={field.rows ?? 3} />
      ) : field.type === "select" ? (
        <NativeSelect {...shared} defaultValue={field.defaultValue ?? ""} className="w-full">
          <NativeSelectOption value="" disabled={required}>
            {field.emptyLabel ?? (required ? "Choose an option" : "None")}
          </NativeSelectOption>
          {withSaved(field.options, [field.defaultValue ?? ""]).map((option) => (
            <NativeSelectOption key={option.value} value={option.value}>
              {option.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
      ) : field.type === "file" ? (
        <Input {...shared} type="file" accept={field.accept.join(",")} />
      ) : field.type === "csv" ? (
        <Input {...shared} type="file" accept=".csv,.txt,text/csv,text/plain" />
      ) : (
        <Input
          {...shared}
          type={field.type === "amount" ? "text" : field.type}
          inputMode={field.type === "amount" ? "decimal" : undefined}
          defaultValue={field.defaultValue ?? ""}
          placeholder={field.placeholder}
          autoComplete={field.autoComplete}
          min={field.min}
          max={field.max}
        />
      )}
      {notes}
    </div>
  );
}
