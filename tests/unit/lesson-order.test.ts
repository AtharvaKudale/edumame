import { describe, expect, it } from "vitest";

import { inOrder, neighbours, nextLesson } from "@/features/learning/order";

const lesson = (id: string, position: number, created_at: string, isDone = false) => ({
  id,
  position,
  created_at,
  learning_progress: isDone ? [{}] : [],
});
const lessons = inOrder([
  lesson("c", 2, "2026-01-01"),
  lesson("b", 1, "2026-01-02"),
  lesson("a", 1, "2026-01-01", true),
]);

describe("lesson order", () => {
  it("sorts by position, then by creation", () => {
    expect(lessons.map(({ id }) => id)).toEqual(["a", "b", "c"]);
  });

  it("finds the first lesson that is not done", () => {
    expect(nextLesson(lessons)?.id).toBe("b");
    expect(nextLesson(lessons.slice(0, 1))).toBeUndefined();
  });

  it("finds the lessons around one", () => {
    expect(neighbours(lessons, "a").previous).toBeUndefined();
    expect(neighbours(lessons, "b")).toMatchObject({ previous: { id: "a" }, next: { id: "c" } });
    expect(neighbours(lessons, "c").next).toBeUndefined();
    expect(neighbours(lessons, "x")).toEqual({});
  });
});
