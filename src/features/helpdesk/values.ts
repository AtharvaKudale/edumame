export const TICKET_CATEGORIES = {
  fees: "Fees",
  admission: "Admission",
  classes: "Classes and timetable",
  exams: "Exams and results",
  login: "Login or app",
  other: "Something else",
} as const;
export type TicketCategory = keyof typeof TICKET_CATEGORIES;
export const CATEGORY_KEYS = Object.keys(TICKET_CATEGORIES) as [
  TicketCategory,
  ...TicketCategory[],
];
export const TICKET_STATUSES = ["open", "in_progress", "solved"] as const;
export const PRIORITIES = ["low", "normal", "high"] as const;
