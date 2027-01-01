import { describe, expect, it } from "vitest";

import { isPublicRoute, safeRedirectPath } from "@/lib/auth/routes";

describe("isPublicRoute", () => {
  it.each([
    "/",
    "/login",
    "/preview",
    "/preview/teacher",
    "/api/live-classes/1",
    "/join",
    "/join/demo",
  ])("allows %s", (path) => {
    expect(isPublicRoute(path)).toBe(true);
  });

  it.each([
    "/dashboard",
    "/students/1",
    "/login/extra",
    "/join-requests",
    "/welcome",
    "/previewer",
    "/api/reports",
    "/new-page",
  ])("protects %s", (path) => {
    expect(isPublicRoute(path)).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("keeps a path on this site", () => {
    expect(safeRedirectPath("/students?page=2#top")).toBe("/students?page=2#top");
  });

  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "/.//evil.example",
    "/\t/evil.example",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("rejects %j", (value) => {
    expect(safeRedirectPath(value, "/dashboard")).toBe("/dashboard");
  });
});
