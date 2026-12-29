import { z } from "zod";

export const PEN_COLORS = { red: "#dc2626", green: "#15803d", blue: "#1d4ed8" } as const;
export type PenColor = keyof typeof PEN_COLORS;

/** Points are pairs of x and y, measured in widths of the page, so marks fit every screen. */
export const penMarkSchema = z.object({
  tool: z.enum(["pen", "tick", "cross", "text"]),
  color: z.enum(["red", "green", "blue"]),
  points: z.array(z.number().min(-1).max(10)).min(2).max(4000),
  text: z.string().max(300).optional(),
});
export type PenMark = z.infer<typeof penMarkSchema>;

export type Marking = {
  can_write: boolean;
  title: string;
  student: string;
  attempt_id: string | null;
  assignment_id: string | null;
  pages: Record<string, PenMark[]>;
};
