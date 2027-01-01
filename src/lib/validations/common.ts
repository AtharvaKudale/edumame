import { z } from "zod";

/** Search parameters shared by every list page. Bad input falls back safely. */
export const listParamsSchema = z.object({
  page: z.coerce.number().int().min(1).max(1_000_000).catch(1),
  q: z.string().trim().max(100).catch(""),
});

export type ListParams = z.infer<typeof listParamsSchema>;
