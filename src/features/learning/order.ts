type Ordered = { id: string; position: number; created_at: string };

/** The order in which students go through lessons. Equal positions follow the time of creation. */
export const inOrder = <T extends Ordered>(rows: readonly T[]): T[] =>
  rows.toSorted(
    (a, b) =>
      a.position - b.position ||
      a.created_at.localeCompare(b.created_at) ||
      a.id.localeCompare(b.id),
  );

/** The first lesson that is not done, or undefined when all are. */
export const nextLesson = <T extends { learning_progress: readonly unknown[] }>(
  lessons: readonly T[],
): T | undefined => lessons.find((lesson) => lesson.learning_progress.length === 0);

/** The lessons before and after one lesson of a module. */
export function neighbours<T extends { id: string }>(lessons: readonly T[], id: string) {
  const index = lessons.findIndex((lesson) => lesson.id === id);
  return index === -1 ? {} : { previous: lessons[index - 1], next: lessons[index + 1] };
}
