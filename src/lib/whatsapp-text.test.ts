import { describe, expect, it } from "vite-plus/test";

import { boldParts, withoutMarks } from "#/lib/whatsapp-text.ts";

/** The parts in bold, of a text whose parts put together say all of it. */
const boldOf = (text: string) => boldParts(text).flatMap((part) => (part.isBold ? part.text : []));

describe("what WhatsApp shows in bold", () => {
  it.each([
    ["*Total: $ 1*\nIVA incluido", ["Total: $ 1"]],
    ["Hola *Ana*, son *2*.", ["Ana", "2"]],
    ["(*urgente*)", ["urgente"]],
    ["*¿Llegó?*", ["¿Llegó?"]],
  ])("is what %j has between asterisks", (text, bold) => {
    expect(boldOf(text)).toEqual(bold);
  });

  it.each(["2*3*4", "* uno * dos", "5 * 3 = 15 *", "*abierto", "**", "*uno\ndos*", "año*s*"])(
    "is nothing in %j, which stays as written",
    (text) => {
      expect(boldParts(text)).toEqual([{ text, isBold: false }]);
      expect(withoutMarks(text)).toBe(text);
    },
  );

  it("loses only its asterisks where there is no bold", () => {
    expect(withoutMarks("*Presupuesto N° 2*\n2*3 y *más*")).toBe("Presupuesto N° 2\n2*3 y más");
  });
});
