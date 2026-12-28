import { readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/permissions/catalogue";

const seed = readFileSync("supabase/migrations/20261228080100_permission_seed.sql", "utf8");

describe("permission seed", () => {
  it("grants in the database what the catalogue says", () => {
    const grants = [...seed.matchAll(/\('(\w+)', '([\w.]+)', '(institute|assigned|own|linked)'\)/g)]
      .map(([, role, permission, scope]) => `${role} ${permission} ${scope}`)
      .sort();
    const expected = Object.entries(ROLE_PERMISSIONS)
      .flatMap(([role, permissions]) =>
        Object.entries(permissions).map(([permission, scope]) => `${role} ${permission} ${scope}`),
      )
      .sort();
    expect(grants).toEqual(expected);
  });

  it("lists every permission", () => {
    for (const permission of Object.keys(PERMISSIONS)) expect(seed).toContain(`('${permission}',`);
  });
});
