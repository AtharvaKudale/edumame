import { describe, expect, it } from "vitest";

import { buildContentSecurityPolicy } from "@/lib/security/csp";

describe("buildContentSecurityPolicy", () => {
  it("allows only nonced scripts in production", () => {
    const csp = buildContentSecurityPolicy({ nonce: "abc", isDevelopment: false });
    expect(csp).toContain("script-src 'self' 'nonce-abc' 'strict-dynamic';");
    expect(csp).not.toContain("unsafe-eval");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain("frame-src https://www.youtube-nocookie.com https://player.vimeo.com;");
  });

  it("allows the video server, and nothing without one", () => {
    const options = { nonce: "abc", isDevelopment: false };
    expect(
      buildContentSecurityPolicy({ ...options, videoUrl: "wss://live.example.org" }),
    ).toContain("connect-src 'self' wss://live.example.org https://live.example.org;");
    expect(buildContentSecurityPolicy(options)).toContain("connect-src 'self';");
  });

  it("allows the Supabase origin over HTTP and WebSocket", () => {
    const csp = buildContentSecurityPolicy({
      nonce: "abc",
      isDevelopment: false,
      supabaseUrl: "https://ref.supabase.co/",
    });
    expect(csp).toContain("connect-src 'self' https://ref.supabase.co wss://ref.supabase.co;");
  });
});
