import { ROLE_LABELS, ROLES } from "../../config/roles.ts";
import { PERMISSIONS, ROLE_PERMISSIONS, type Permission } from "./catalogue.ts";

const renderIntro = (scopes: string) => `# Role and permission matrix

Generated from \`src/lib/permissions/catalogue.ts\` by \`npm run docs:permissions\`. Do not edit it by hand:
a unit test fails when the two differ.

Each cell shows how far the permission reaches. An empty cell means denied.

${scopes}

Rules that apply on top of the table:

- No permission ever reaches another institute.
- A user can hold several roles. The user then has the union of their grants.
- Students and parents see results only after publication, and invoices only after issue.
- The person who requests a fee adjustment cannot approve it.
- Administrators oversee fees but do not record payments. An administrator who also handles cash
  needs the accountant role, which leaves a trace in the audit log.
- Hiding a menu item is not a control. RLS policies and database functions make the binding check.

Some grants are defaults that wait for confirmation. See [DECISIONS.md](DECISIONS.md).
`;

/** Pads cells the way Prettier does, so formatting never changes the file. */
function renderTable(rows: string[][]): string {
  const widths = rows[0]!.map((_, column) =>
    Math.max(3, ...rows.map((row) => row[column]!.length)),
  );
  const line = (cells: string[]) =>
    `| ${cells.map((cell, column) => cell.padEnd(widths[column]!)).join(" | ")} |`;
  const [header, ...body] = rows;
  return [line(header!), line(widths.map((width) => "-".repeat(width))), ...body.map(line)].join(
    "\n",
  );
}

const SCOPE_ROWS = [
  ["Scope", "Records reached"],
  ["institute", "Every record of the user's institute"],
  ["branch", "Records of the batches and staff of the branch in the user's staff record"],
  ["assigned", "Batches and subjects the teacher is allocated to"],
  ["own", "The user's own records"],
  ["linked", "Records of children linked to the guardian"],
];

export function renderPermissionMatrix(): string {
  const header = ["Permission", "Meaning", ...ROLES.map((role) => ROLE_LABELS[role])];
  const rows = (Object.keys(PERMISSIONS) as Permission[]).map((permission) => [
    `\`${permission}\``,
    PERMISSIONS[permission],
    ...ROLES.map((role) => ROLE_PERMISSIONS[role][permission] ?? ""),
  ]);
  return `${renderIntro(renderTable(SCOPE_ROWS))}\n${renderTable([header, ...rows])}\n`;
}
