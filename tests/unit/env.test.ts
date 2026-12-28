import { afterEach, describe, expect, it, vi } from "vitest";

import { isLayoutPreviewEnabled, parsePublicEnv } from "@/lib/env";

afterEach(() => vi.unstubAllEnvs());

describe("parsePublicEnv", () => {
  it("applies the default site URL", () => {
    const env = parsePublicEnv({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "key",
      NEXT_PUBLIC_SITE_URL: "",
    });
    expect(env.NEXT_PUBLIC_SITE_URL).toBe("http://localhost:3000");
  });

  it("names the bad variables without printing their values", () => {
    const parse = () =>
      parsePublicEnv({
        NEXT_PUBLIC_SUPABASE_URL: "not-a-url",
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "",
      });
    expect(parse).toThrow(/NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY/);
    expect(parse).not.toThrow(/not-a-url/);
  });
});

describe("isLayoutPreviewEnabled", () => {
  it("is off by default and always off in Vercel production", () => {
    vi.stubEnv("ENABLE_LAYOUT_PREVIEW", "");
    expect(isLayoutPreviewEnabled()).toBe(false);
    vi.stubEnv("ENABLE_LAYOUT_PREVIEW", "true");
    expect(isLayoutPreviewEnabled()).toBe(true);
    vi.stubEnv("VERCEL_ENV", "production");
    expect(isLayoutPreviewEnabled()).toBe(false);
  });
});
