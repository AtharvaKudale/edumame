import { describe, expect, it } from "vitest";

import { readCardCode } from "@/features/services/card-code";

const TOKEN = "078f3911-abc3-4314-9a40-f55ff531734d";

describe("readCardCode", () => {
  it("reads a card, also when a reader types capitals", () => {
    expect(readCardCode(`EDUMAME:${TOKEN}`)).toBe(TOKEN);
    expect(readCardCode(` EDUMAME:${TOKEN.toUpperCase()}\n`)).toBe(TOKEN);
  });
  it("refuses other codes", () => {
    for (const text of ["", TOKEN, "https://example.test", "EDUMAME:123", `EDUMAME:${TOKEN}0`]) {
      expect(readCardCode(text)).toBeNull();
    }
  });
});
