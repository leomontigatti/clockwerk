import { phoneDigits } from "#/lib/argentine-phone.ts";

export const digitsOf = (text: string) => text.replaceAll(/\D/g, "");

/**
 * What two spellings of a phone share: an Argentine one's area code and number, 10 digits,
 * or all the digits of any other.
 */
export function phoneKey(phone: string) {
  return phoneDigits(phone).replace(/^00/, "");
}
