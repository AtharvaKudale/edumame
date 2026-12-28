/** The file route checks on every request whether this person may see the picture. */
export function QuestionImage({ questionId, number }: { questionId: string; number: number }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element -- private file behind a short-lived link
    <img
      src={`/files/question/${questionId}`}
      alt={`Picture for question ${number}`}
      className="max-h-96 max-w-full rounded-md border bg-white object-contain"
    />
  );
}
