import type { Field } from "@/components/forms/fields";
import { createClient } from "@/lib/supabase/client";

/** Uploads the chosen files and puts their paths into the form. Returns errors by field. */
export async function uploadFiles(
  formData: FormData,
  fields: readonly Field[],
): Promise<Record<string, string>> {
  for (const field of fields) {
    if (field.type === "csv") {
      const file = formData.get(field.name);
      if (!(file instanceof File) || file.size === 0) continue;
      // A form to the server may hold 1 MB.
      if (file.size > 900_000) return { [field.name]: "Use a file under 900 KB" };
      formData.set(field.name, await file.text());
      formData.set(`${field.name}_name`, file.name.slice(0, 200));
      continue;
    }
    if (field.type !== "file") continue;
    const file = formData.get(field.name);
    formData.delete(field.name);
    if (!(file instanceof File) || file.size === 0) continue;
    if (file.size > field.maxMegabytes * 1_048_576) {
      return { [field.name]: `Use a file under ${field.maxMegabytes} MB` };
    }
    if (!field.accept.includes(file.type)) {
      return { [field.name]: "This type of file is not allowed" };
    }
    // The generated name keeps personal details out of the path.
    const path = `${field.folder}/${crypto.randomUUID()}`;
    const { error } = await createClient()
      .storage.from(field.bucket)
      .upload(path, file, { contentType: file.type });
    if (error) return { [field.name]: "The upload failed. Try again." };
    formData.set(`${field.name}_path`, path);
    formData.set(`${field.name}_type`, file.type);
    formData.set(`${field.name}_size`, String(file.size));
    formData.set(`${field.name}_name`, file.name.slice(0, 200));
  }
  return {};
}
