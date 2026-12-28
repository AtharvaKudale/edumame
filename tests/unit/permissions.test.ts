import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { ROLES, type Role } from "@/config/roles";
import { can, getScopes, type Permission } from "@/lib/permissions";
import { PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/permissions/catalogue";
import { renderPermissionMatrix } from "@/lib/permissions/render-matrix";

const scopesOf = (role: Role) => new Set(Object.values(ROLE_PERMISSIONS[role]));

describe("role permissions", () => {
  it("grants every permission to at least one role", () => {
    const unused = (Object.keys(PERMISSIONS) as Permission[]).filter((p) => !can(ROLES, p));
    expect(unused).toEqual([]);
  });

  it("keeps students and parents to their own scope", () => {
    expect(scopesOf("student")).not.toContain("assigned");
    expect(scopesOf("student")).not.toContain("linked");
    expect(scopesOf("parent")).not.toContain("assigned");
    const shared = ["institute.read", "calendar.read", "current_affairs.read"];
    for (const role of ["student", "parent"] as const) {
      const wide = Object.entries(ROLE_PERMISSIONS[role]).filter(([, s]) => s === "institute");
      expect(wide.map(([permission]) => permission).sort()).toEqual([...shared].sort());
    }
  });

  it.each<[Permission, Role[]]>([
    ["questions.manage", ["administrator", "teacher"]],
    ["payments.record", ["accountant"]],
    ["payments.void", ["administrator"]],
    ["adjustments.approve", ["administrator"]],
    ["applications.approve", ["administrator"]],
    ["users.manage", ["administrator"]],
    ["audit.read", ["administrator"]],
    ["exams.attempt", ["student"]],
  ])("limits %s", (permission, allowed) => {
    expect(ROLES.filter((role) => can([role], permission))).toEqual(allowed);
  });

  it("separates requesting an adjustment from approving it", () => {
    const both = ROLES.filter(
      (role) => can([role], "adjustments.request") && can([role], "adjustments.approve"),
    );
    expect(both).toEqual([]);
  });

  it("combines the scopes of several roles", () => {
    expect(getScopes(["teacher", "parent"], "attendance.read")).toEqual(["assigned", "linked"]);
    expect(can([], "institute.read")).toBe(false);
  });

  it("matches the generated document", () => {
    const document = readFileSync("docs/ROLE_PERMISSION_MATRIX.md", "utf8").replace(/\r\n/g, "\n");
    expect(document).toBe(renderPermissionMatrix());
  });
});
