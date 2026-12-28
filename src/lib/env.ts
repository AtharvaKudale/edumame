import { z } from "zod";

/** An unset variable in a .env file arrives as an empty string. */
const emptyToUndefined = (value: unknown) => (value === "" ? undefined : value);

const publicEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z.preprocess(emptyToUndefined, z.url()),
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: z.preprocess(emptyToUndefined, z.string().min(1)),
  NEXT_PUBLIC_SITE_URL: z.preprocess(emptyToUndefined, z.url().default("http://localhost:3000")),
});

export type PublicEnv = z.infer<typeof publicEnvSchema>;

// Next.js inlines NEXT_PUBLIC_ variables only when each one is written out in full.
const readPublicEnv = () => ({
  NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  NEXT_PUBLIC_SITE_URL: process.env.NEXT_PUBLIC_SITE_URL,
});

export function parsePublicEnv(source: Record<string, unknown>): PublicEnv {
  const result = publicEnvSchema.safeParse(source);
  if (!result.success) {
    // Name the variables, never their values.
    const names = [...new Set(result.error.issues.map((issue) => issue.path.join(".")))];
    throw new Error(`Missing or invalid environment variables: ${names.join(", ")}`);
  }
  return result.data;
}

/** Read when needed, not at import, so that a build works without credentials. */
export const getPublicEnv = (): PublicEnv => parsePublicEnv(readPublicEnv());

export const isSupabaseConfigured = (): boolean =>
  publicEnvSchema.safeParse(readPublicEnv()).success;

/** The layout preview is a review aid. Production deployments never serve it. */
export const isLayoutPreviewEnabled = (): boolean =>
  process.env.ENABLE_LAYOUT_PREVIEW === "true" && process.env.VERCEL_ENV !== "production";
