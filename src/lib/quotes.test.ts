import { describe, expect, it } from "vite-plus/test";

import { priceText, readPrice } from "#/lib/quotes.ts";

describe("a price as staff write it", () => {
  it("is written back with its thousands apart, and cents when it has some", () => {
    expect([2_500_000, 125_050, 29, null].map(priceText)).toEqual([
      "25.000",
      "1.250,50",
      "0,29",
      "",
    ]);
  });

  it.each([
    ["25000", 2_500_000],
    ["25.000", 2_500_000],
    ["$ 1.250,50", 125_050],
    ["1250,5", 125_050],
    ["1250.50", 125_050],
    ["1.250.000", 125_000_000],
    ["0,29", 29],
    [" ", null],
  ])("reads %j", (text, centavos) => {
    expect(readPrice(text)).toBe(centavos);
  });

  it.each(["25.00.0", "mil", "-5", "1,250.50", "12,345"])("does not guess at %j", (text) => {
    expect(readPrice(text)).toBeNaN();
  });

  it("reads back what the field shows", () => {
    for (const centavos of [2_500_000, 125_050, 29, 0, null]) {
      expect(readPrice(priceText(centavos))).toBe(centavos);
    }
  });
});
