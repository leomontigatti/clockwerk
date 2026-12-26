/** Text as a search compares it: accents and case aside. */
const plain = (text: string) =>
  text
    .normalize("NFD")
    .replaceAll(/\p{Diacritic}/gu, "")
    .toLowerCase();

const digitsOf = (text: string) => text.replaceAll(/\D/g, "");

/**
 * What tells whether a record holds `search`: all of its words in `texts`, in any order, or its
 * digits in one of `numbers`, however either was punctuated. An empty search is in every record.
 */
export function searcher(search: string) {
  const words = plain(search).split(/\s+/).filter(Boolean);
  // A search with letters in it is not a number, whatever digits it has.
  const digits = /\p{L}/u.test(search) ? "" : digitsOf(search);
  return (record: { texts: (string | null)[]; numbers: (string | null)[] }) => {
    const text = plain(record.texts.filter((one) => one !== null).join(" "));
    return (
      words.every((word) => text.includes(word)) ||
      (digits !== "" &&
        record.numbers.some((number) => number !== null && digitsOf(number).includes(digits)))
    );
  };
}
