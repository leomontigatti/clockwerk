import { parsePhoneNumberFromString } from "libphonenumber-js/core";

import { argentinePhoneMetadata } from "#/lib/argentine-phone-metadata.ts";

// Phones as a person here types and reads them. A form holds the ten digits, the area code without
// its 0 and the number without its 15, and a record E.164, the format WhatsApp needs. A number from
// another country only ever arrives already saved: it is shown whole and kept as it is.

export const phonePlaceholder = "3515551234";
export const phoneHint = "Código de área sin 0 y número sin 15.";

const tenDigits = /^(?:11\d{8}|[23]\d{9})$/;

const isForeign = (phone: string) => /^\+(?!54)/.test(phone.trim());

/** The ten digits a text spells, with or without its 54, 9, 0 and 15; `null` when it spells none. */
function nationalDigits(text: string): string | null {
  const national = parsePhoneNumberFromString(
    text,
    "AR",
    argentinePhoneMetadata,
  )?.nationalNumber.replace(/^9(?=\d{10}$)/, "");
  return national !== undefined && tenDigits.test(national) ? national : null;
}

/** What the field holds of what is typed or pasted in it: the ten digits it spells, or its digits. */
export function phoneDigits(typed: string): string {
  return nationalDigits(typed) ?? typed.replaceAll(/\D/g, "");
}

/** A saved phone as the field takes it: its ten digits, or a foreign one whole. */
export const phoneFieldValue = (saved: string | null) =>
  saved === null || isForeign(saved) ? (saved?.trim() ?? "") : phoneDigits(saved);

/** Whether the field holds a foreign number, which it shows and never changes. */
export const isForeignPhone = isForeign;

/** Why a field that is not empty cannot be saved, or `null`. */
export function phoneProblem(value: string): string | null {
  if (value === "" || isForeign(value) || tenDigits.test(value)) {
    return null;
  }
  return value.length === 10 ? "Revisá el código de área." : "Ingresá 10 números.";
}

/** The field's value in E.164, as a mobile, or `null` when it is empty or has a problem. */
export function phoneToSave(value: string): string | null {
  if (isForeign(value)) {
    return value;
  }
  return tenDigits.test(value) ? `+549${value}` : null;
}

/** A saved phone to read, `351 555-1234`; one that is not Argentine, as it was saved. */
export function formatPhone(saved: string): string {
  const national = isForeign(saved) ? null : nationalDigits(saved);
  // Without the mobile's 9, which the library would write as a 15.
  return national === null
    ? saved
    : (parsePhoneNumberFromString(`+54${national}`, argentinePhoneMetadata)
        ?.formatNational()
        .replace(/^0/, "") ?? saved);
}
