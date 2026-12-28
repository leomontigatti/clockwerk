import { Input as InputPrimitive } from "@ui-sdk/react/input";
import { cn } from "cn";
import type { ComponentProps } from "react";

// Look: shadcn/ui's input (MIT, LICENSE-shadcn-ui.md). A wrong field keeps its red border when
// it has the focus, and takes the grey ring, so the focus still shows. Text is 16px on a phone:
// under that, iOS zooms in on focus.

/** The field's look, for another control drawn as one, such as a combobox's box. */
export const inputClassName =
  "h-8 w-full min-w-0 rounded-lg border border-input bg-transparent px-2.5 py-1 text-base transition-colors duration-150 outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:pointer-events-none disabled:bg-input/50 disabled:opacity-50 aria-invalid:border-destructive not-focus-visible:aria-invalid:ring-3 not-focus-visible:aria-invalid:ring-destructive/20 md:text-sm dark:bg-input/30 dark:disabled:bg-input/80 dark:aria-invalid:border-destructive/50 dark:not-focus-visible:aria-invalid:ring-destructive/40";

export type InputProps = Omit<ComponentProps<typeof InputPrimitive>, "className"> & {
  className?: string;
};

export function Input({ className, ...props }: InputProps) {
  return <InputPrimitive className={cn(inputClassName, className)} {...props} />;
}
