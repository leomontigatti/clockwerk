import { describe, expect, it } from "vite-plus/test";

import { phoneKey } from "#/lib/phones.ts";

describe("phoneKey", () => {
  it.each([
    "5491100000101",
    "+54 9 11 0000-0101",
    "+54 11 0000-0101",
    "11 0000 0101",
    "011 15 0000-0101",
    "+54 011 15 0000-0101",
    "11 15 0000 0101",
  ])("reads %s as the same Buenos Aires phone", (phone) => {
    expect(phoneKey(phone)).toBe("1100000101");
  });

  it.each([
    ["0351 15 500-0101", "3515000101"],
    ["02966 15 40-0101", "2966400101"],
    ["+54 9 2966 40-0101", "2966400101"],
  ])("reads one with a longer area code: %s", (phone, key) => {
    expect(phoneKey(phone)).toBe(key);
  });

  it("reads a phone past the note beside it", () => {
    expect(phoneKey("+54 9 351 500-0101 (Ana)")).toBe("3515000101");
  });

  it("reads a foreign phone the same with a + or a 00", () => {
    expect(phoneKey("00598 99 000 101")).toBe(phoneKey("+598 99 000 101"));
  });

  it("keeps a foreign phone apart from an Argentine one that ends alike", () => {
    expect(phoneKey("+55 11 90000 0101")).toBe("5511900000101");
  });
});
