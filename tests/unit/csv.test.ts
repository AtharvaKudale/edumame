import { describe, expect, it } from "vitest";

import { toCsv } from "@/lib/csv";

describe("toCsv", () => {
  it("quotes separators, quotes and line breaks", () => {
    expect(toCsv([["a,b", 'say "hi"', "x\ny", null, 1.5]])).toBe(
      '\uFEFF"a,b","say ""hi""","x\ny",,1.5\r\n',
    );
  });

  it("disarms text that a spreadsheet would run as a formula", () => {
    expect(toCsv([["=1+1", "+1", "-1", "@x", -1]])).toBe("\uFEFF'=1+1,'+1,'-1,'@x,-1\r\n");
  });
});
