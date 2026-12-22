import { Input as InputPart } from "@ui-sdk/react/input";
import type { ComponentProps } from "react";

/** The box a value is typed or picked in: an input's, a password's, a select's. */
export const controlClass =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent text-base transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 data-invalid:border-destructive md:text-sm dark:bg-input/30";

/** One line of text, inside a `Field` that names it. */
export function Input(props: Omit<ComponentProps<typeof InputPart>, "className">) {
  return <InputPart className={`${controlClass} px-2.5 py-1`} {...props} />;
}
