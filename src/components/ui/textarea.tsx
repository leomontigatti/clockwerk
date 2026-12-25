"use client";

import { Textarea as TextareaPrimitive } from "@ui-sdk/react/textarea";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * UI SDK's native textarea: inside a `Field` it takes the field's label,
 * description and invalid state, as Input does; `autoResize` grows it with
 * its text and `submitShortcut` submits its form from the keyboard. It
 * takes a native textarea's props as they are, so a wrapper typed
 * `React.ComponentProps<"textarea">` passes them on. The structure is
 * written here; the look is the style's.
 */

type TextareaPrimitiveProps = React.ComponentProps<typeof TextareaPrimitive>;

/** A value as React takes a textarea's: a number or an array as its text. */
type NativeValue = string | number | readonly string[];

/**
 * UI SDK's `onSubmit`, which runs on the submit shortcut, or a native
 * textarea's, which it's typed as in `React.ComponentProps<"textarea">` but
 * which never runs there (only a form receives a submit event).
 */
type SubmitHandler =
  | TextareaPrimitiveProps["onSubmit"]
  | React.ComponentProps<"textarea">["onSubmit"];

export type TextareaProps = Omit<
  TextareaPrimitiveProps,
  "className" | "value" | "defaultValue" | "onSubmit"
> & {
  className?: string;
  /** The value, for a controlled field. */
  value?: NativeValue;
  /** The value it starts with. A form reset returns here. */
  defaultValue?: NativeValue;
  /**
   * Runs on the submit shortcut (`submitShortcut`), with the value, unless
   * an input method is composing. Without it, the shortcut submits the form.
   */
  onSubmit?: SubmitHandler;
};

const asText = (value: NativeValue | undefined) =>
  value === undefined ? undefined : String(value);

export const Textarea = (props: TextareaProps) => {
  const { className, value, defaultValue, onSubmit, ...rest } = props;

  return (
    <TextareaPrimitive
      className={cn(
        "outline-none border-input dark:bg-input/30 focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 disabled:bg-input/50 dark:disabled:bg-input/80 rounded-lg border bg-transparent px-2.5 py-2 text-base transition-colors focus-visible:ring-3 aria-invalid:ring-3 md:text-sm field-sizing-content flex min-h-16 w-full placeholder:text-muted-foreground disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      defaultValue={asText(defaultValue)}
      onSubmit={onSubmit as TextareaPrimitiveProps["onSubmit"]}
      value={asText(value)}
      {...rest}
    />
  );
};
