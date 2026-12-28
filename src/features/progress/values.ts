export const BADGES = {
  top_three: "Top three",
  full_marks: "Full marks",
  attendance: "Always there",
  on_time: "On time",
} as const;
export type BadgeKind = keyof typeof BADGES;

/** Below this a topic counts as weak, once there are enough questions to tell. */
export const WEAK_PERCENTAGE = 50;
export const ENOUGH_QUESTIONS = 3;

export const isWeak = (topic: { questions: number; percentage: number }) =>
  topic.questions >= ENOUGH_QUESTIONS && topic.percentage < WEAK_PERCENTAGE;
