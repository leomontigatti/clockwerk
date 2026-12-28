import { phoneDigits } from "#/lib/argentine-phone.ts";

/** Text as a search compares it: accents and case aside. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

/**
 * Whether an option is what `query` looks for: all of its words in the option's texts, in any order,
 * or its digits in one of them, however either phone was written. An empty query matches everything.
 */
export function matchesOption(texts: readonly string[], query: string): boolean {
  const text = plain(texts.join(" "));
  const words = plain(query).split(/[\s-]+/);
  if (words.every((word) => text.includes(word))) {
    return true;
  }
  // A query with letters in it is not a number, whatever digits it has.
  const digits = /\p{L}/u.test(query) ? "" : phoneDigits(query);
  return digits !== "" && texts.some((one) => phoneDigits(one).includes(digits));
}
