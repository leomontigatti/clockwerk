import type { ComponentProps } from "react";

import { Input } from "#/components/ui/input.tsx";
import { isForeignPhone, phoneDigits, phonePlaceholder } from "#/lib/argentine-phone.ts";

export type PhoneInputProps = Omit<
  ComponentProps<typeof Input>,
  "defaultValue" | "inputMode" | "onValueChange" | "type" | "value"
> & {
  /** Its ten digits, or a foreign number whole: `phoneFieldValue` reads it from the record. */
  value: string;
  onValueChange: (value: string) => void;
};

/** An Argentine phone: takes digits alone, and cleans a whole number pasted in to its ten. */
export function PhoneInput({ value, onValueChange, readOnly, ...props }: PhoneInputProps) {
  return (
    <Input
      autoComplete="tel-national"
      placeholder={phonePlaceholder}
      {...props}
      type="tel"
      inputMode="numeric"
      value={value}
      onValueChange={(typed) => onValueChange(phoneDigits(typed))}
      readOnly={readOnly || isForeignPhone(value)}
    />
  );
}
