import { writeFileSync } from "node:fs";

import { renderPermissionMatrix } from "../src/lib/permissions/render-matrix.ts";

// Run with `npm run docs:permissions` after changing the catalogue.
writeFileSync("docs/ROLE_PERMISSION_MATRIX.md", renderPermissionMatrix());
