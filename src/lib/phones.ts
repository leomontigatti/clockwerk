// The ways one phone is written in Argentina: with or without the country's 54 and its
// mobile 9, the area code's 0 and the local 15.

export const digitsOf = (text: string) => text.replaceAll(/\D/g, "");

/**
 * What two spellings of a phone share: an Argentine one's area code and number, 10 digits,
 * or all the digits of any other.
 */
export function phoneKey(phone: string) {
  const digits = digitsOf(phone).replace(/^00/, "");
  const national = digits
    .replace(/^549?(?=0?\d{10,12}$)/, "")
    .replace(/^0/, "")
    .replace(/^(?:(11)15(\d{8})|(\d{3})15(\d{7})|(\d{4})15(\d{6}))$/, "$1$2$3$4$5$6");
  return national.length === 10 ? national : digits;
}
