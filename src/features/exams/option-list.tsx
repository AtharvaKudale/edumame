type Option = { body: string; is_selected: boolean; is_correct: boolean };

export function OptionList({ options }: { options: readonly Option[] }) {
  if (options.length === 0) return null;
  return (
    <ul className="space-y-1">
      {options.map((option) => (
        <li key={option.body} className="flex flex-wrap gap-2">
          <span>{option.body}</span>
          <span className="text-muted-foreground">
            {[option.is_selected && "chosen", option.is_correct && "correct"]
              .filter(Boolean)
              .join(", ")}
          </span>
        </li>
      ))}
    </ul>
  );
}
