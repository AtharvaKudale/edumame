export const AFFAIR_CATEGORIES = {
  national: "National",
  international: "International",
  economy: "Economy",
  science: "Science and technology",
  sports: "Sports",
  awards: "Awards and people",
  other: "Other",
} as const;
export type AffairCategory = keyof typeof AFFAIR_CATEGORIES;
export const AFFAIR_KEYS = Object.keys(AFFAIR_CATEGORIES) as [AffairCategory, ...AffairCategory[]];
