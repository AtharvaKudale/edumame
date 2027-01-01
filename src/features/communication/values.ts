/** The kinds that notifications.kind allows. */
export const NOTIFICATION_KINDS = {
  announcement: "Announcements",
  attendance: "Absences",
  assignment: "New assignments",
  exam: "Exams",
  result: "Marks and results",
  fee: "Fees and reminders",
  discussion: "Doubts, discussions and mentor",
  helpdesk: "Helpdesk",
  join_request: "Requests to join",
} as const;

export type NotificationKind = keyof typeof NOTIFICATION_KINDS;
export const KINDS = Object.keys(NOTIFICATION_KINDS) as NotificationKind[];

export type NotificationItem = {
  id: string;
  title: string;
  body: string | null;
  link: string | null;
  read_at: string | null;
  created_at: string;
};
