"use client";

import {
  PasswordInputControl,
  PasswordInput as PasswordInputPrimitive,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import type React from "react";
import { createContext, useContext } from "react";
import { cn } from "#/lib/utils.ts";
import { buttonVariants } from "#/components/ui/button.tsx";
import { inputClassName } from "#/components/ui/input.tsx";
import {
  InputGroup,
  InputGroupAddon,
  inputGroupButtonVariants,
} from "#/components/ui/input-group.tsx";

export {
  createPasswordInputController,
  type PasswordInputController,
  type PasswordInputVisibleChangeReason,
} from "@ui-sdk/react/password-input";

/*
 * UI SDK's password input: a native password field and a toggle button that
 * shows and hides what's typed, keeping the caret where it was. It holds the
 * value and whether it shows, hides the password again as its form submits,
 * and marks Caps Lock (`data-capslock`) while the field has focus. Inside a
 * `Field` it takes the field's label, description, name and invalid state.
 * The group is the Input Group; a style draws it through its hooks.
 */

/** A part's props with a class string, merged with the part's own classes. */
type WithClassName<T> = Omit<T, "className"> & { className?: string };

export type PasswordInputProps = WithClassName<
  React.ComponentProps<typeof PasswordInputPrimitive>
> & {
  /**
   * The field's height: `sm` is 28px, `md` 32px and `lg` 36px.
   *
   * @default "md"
   */
  size?: "sm" | "md" | "lg";
};

export const PasswordInput = (props: PasswordInputProps) => {
  const { className, size = "md", ...rest } = props;

  return (
    <PasswordInputPrimitive
      className={cn("group/password-input flex w-full flex-col items-start", className)}
      data-size={size}
      {...rest}
    />
  );
};

/** The field: the input and its toggle, in an Input Group. */
export const PasswordInputGroup = (props: React.ComponentProps<typeof InputGroup>) => {
  const { className, ...rest } = props;

  return (
    <InputGroup
      className={cn(
        "group-data-[size=lg]/password-input:h-9 group-data-[size=sm]/password-input:h-7",
        className,
      )}
      {...rest}
    />
  );
};

/** The native input: a password field, or a text field while the password shows. */
export const PasswordInputInput = (
  props: WithClassName<React.ComponentProps<typeof PasswordInputControl>>,
) => {
  const { className, ...rest } = props;

  return (
    <PasswordInputControl
      className={cn(
        inputClassName,
        "rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent not-focus-visible:aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent flex-1",
        className,
      )}
      // The styles ring the group while its control has focus, by this slot.
      render={<input data-slot="input-group-control" />}
      {...rest}
    />
  );
};

/** Whether the password shows, for the indicator inside the toggle. */
const VisibleContext = createContext(false);

/**
 * The toggle that shows and hides the password, at the end of the group.
 * Its name stays "Mostrar contraseña", and `aria-pressed` says whether it shows.
 * A press keeps focus in the input; Space or Enter on it from the keyboard
 * keeps focus on it.
 */
export const PasswordInputTrigger = (
  props: WithClassName<Omit<React.ComponentProps<typeof PasswordInputToggle>, "children">> & {
    /** What the button shows: `PasswordInputIndicator`'s eye icons by default. */
    children?: React.ReactNode;
  },
) => {
  const { children, className, ...rest } = props;

  return (
    <InputGroupAddon align="inline-end">
      <PasswordInputToggle
        aria-label="Mostrar contraseña"
        className={cn(
          // Drawn as the group's icon buttons are.
          buttonVariants({ size: "icon-xs", variant: "ghost" }),
          inputGroupButtonVariants({ size: "icon-xs" }),
          "[&.cn-button_svg:not([class*='size-'])]:size-4",
          className,
        )}
        data-size="icon-xs"
        data-variant="ghost"
        {...rest}
      >
        {(state) => (
          <VisibleContext.Provider value={state.visible}>
            {children ?? <PasswordInputIndicator />}
          </VisibleContext.Provider>
        )}
      </PasswordInputToggle>
    </InputGroupAddon>
  );
};

/** Shows `children` while the password shows, and `fallback` while it's hidden. */
export const PasswordInputIndicator = (props: {
  /** What shows while the password shows: an open eye by default. */
  children?: React.ReactNode;
  /** Classes for the indicator's box. */
  className?: string;
  /** What shows while the password is hidden: a crossed-out eye by default. */
  fallback?: React.ReactNode;
}) => {
  const { children, className, fallback } = props;
  const visible = useContext(VisibleContext);

  return (
    <span
      className={cn("contents", className)}
      data-slot="password-input-indicator"
      data-visible={visible || undefined}
    >
      {visible
        ? (children ?? <EyeIcon aria-hidden="true" />)
        : (fallback ?? <EyeOffIcon aria-hidden="true" />)}
    </span>
  );
};
