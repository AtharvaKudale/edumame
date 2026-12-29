import { readdirSync, readFileSync } from "node:fs";

import { describe, expect, it } from "vitest";

import { PERMISSIONS, ROLE_PERMISSIONS } from "@/lib/permissions/catalogue";

// The first seed, and the grants that later migrations add.
const folder = "supabase/migrations";
const seed = readdirSync(folder)
  .map((file) => readFileSync(`${folder}/${file}`, "utf8"))
  .join("\n");

describe("permission seed", () => {
  it("grants in the database what the catalogue says", () => {
    const grants = [
      ...seed.matchAll(/\('(\w+)', '([\w.]+)', '(institute|branch|assigned|own|linked)'\)/g),
    ]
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
