/** ISO weekdays, as PostgreSQL's isodow counts them. */
export const WEEKDAYS = [
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
  "Sunday",
] as const;

export const weekdayOptions = WEEKDAYS.map((label, index) => ({
  value: String(index + 1),
  label,
}));
