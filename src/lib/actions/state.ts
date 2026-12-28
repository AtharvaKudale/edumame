export type ActionState = {
  status: "idle" | "success" | "error";
  message?: string;
  fieldErrors?: Record<string, string>;
};

export const IDLE: ActionState = { status: "idle" };

export type FormAction = (state: ActionState, formData: FormData) => Promise<ActionState>;
