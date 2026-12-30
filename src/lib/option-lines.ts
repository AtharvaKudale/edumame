/** One option per line. A line that starts with * is correct. */
export function parseOptions(text: string): { body: string; is_correct: boolean }[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line !== "" && line !== "*")
    .map((line) =>
      line.startsWith("*")
        ? { body: line.slice(1).trim(), is_correct: true }
        : { body: line, is_correct: false },
    );
}

export const formatOptions = (options: readonly { body: string; isCorrect: boolean }[]) =>
  options.map(({ body, isCorrect }) => (isCorrect ? `* ${body}` : body)).join("\n");
