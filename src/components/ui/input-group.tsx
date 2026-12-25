"use client";

import { InputGroup as InputGroupPrimitive } from "@ui-sdk/react/input";
import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { cn } from "#/lib/utils.ts";
import { Button } from "#/components/ui/button.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Textarea } from "#/components/ui/textarea.tsx";

/*
 * UI SDK's input group: the group is the field, and the input or textarea
 * inside drops its own look. A press on the group's text or icons focuses
 * the field, as a label's would. The group says `data-filled` while the
 * field holds text, and `data-disabled` and `data-readonly` from the field
 * (a disabled `<fieldset>` included). A style draws the group's focus and
 * invalid states from its control (`data-slot="input-group-control"`),
 * never from a field inside a popup opened from an addon, which UI SDK
 * renders in place. That popup takes the page's font weight, cursor and
 * text selection, not the addon's, as a portaled one would; its own
 * classes still win.
 */

export type InputGroupProps = Omit<
  React.ComponentProps<typeof InputGroupPrimitive>,
  "className"
> & {
  className?: string;
};

/** The group's look, for a group around another control, like a combobox's input. */
export const inputGroupVariants = cva(
  "group/input-group border-input dark:bg-input/30 has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:border-ring has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:ring-ring/50 has-[[data-slot][aria-invalid=true]]:[&:not(:has([popover]_[data-slot][aria-invalid=true]))]:ring-destructive/20 has-[[data-slot][aria-invalid=true]]:[&:not(:has([popover]_[data-slot][aria-invalid=true]))]:border-destructive dark:has-[[data-slot][aria-invalid=true]]:[&:not(:has([popover]_[data-slot][aria-invalid=true]))]:ring-destructive/40 has-[[data-slot=input-group-control]:disabled]:[&:not(:has([popover]_:disabled))]:bg-input/50 dark:has-[[data-slot=input-group-control]:disabled]:[&:not(:has([popover]_:disabled))]:bg-input/80 h-8 rounded-lg border transition-colors in-data-[slot=combobox-content]:focus-within:border-inherit in-data-[slot=combobox-content]:focus-within:ring-0 has-[[data-slot=input-group-control]:disabled]:[&:not(:has([popover]_:disabled))]:opacity-50 has-[[data-slot=input-group-control]:focus-visible]:[&:not(:has([popover]_[data-slot=input-group-control]:focus-visible))]:ring-3 has-[[data-slot][aria-invalid=true]]:[&:not(:has([popover]_[data-slot][aria-invalid=true]))]:ring-3 has-[>[data-align=block-end]]:h-auto has-[>[data-wrapper]_[data-align=block-end][data-wrapped~=input-group]]:h-auto has-[>[data-align=block-end]]:flex-col has-[>[data-wrapper]_[data-align=block-end][data-wrapped~=input-group]]:flex-col has-[>[data-align=block-start]]:h-auto has-[>[data-wrapper]_[data-align=block-start][data-wrapped~=input-group]]:h-auto has-[>[data-align=block-start]]:flex-col has-[>[data-wrapper]_[data-align=block-start][data-wrapped~=input-group]]:flex-col has-[>[data-align=block-end]]:[&>input]:pt-3 has-[>[data-wrapper]_[data-align=block-end][data-wrapped~=input-group]]:[&>input]:pt-3 has-[>[data-align=block-end]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:pt-3 has-[>[data-wrapper]_[data-align=block-end][data-wrapped~=input-group]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:pt-3 has-[>[data-align=block-start]]:[&>input]:pb-3 has-[>[data-wrapper]_[data-align=block-start][data-wrapped~=input-group]]:[&>input]:pb-3 has-[>[data-align=block-start]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:pb-3 has-[>[data-wrapper]_[data-align=block-start][data-wrapped~=input-group]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:pb-3 has-[>[data-align=inline-end]]:[&>input]:pe-1.5 has-[>[data-wrapper]_[data-align=inline-end][data-wrapped~=input-group]]:[&>input]:pe-1.5 has-[>[data-align=inline-end]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:pe-1.5 has-[>[data-wrapper]_[data-align=inline-end][data-wrapped~=input-group]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:pe-1.5 has-[>[data-align=inline-start]]:[&>input]:ps-1.5 has-[>[data-wrapper]_[data-align=inline-start][data-wrapped~=input-group]]:[&>input]:ps-1.5 has-[>[data-align=inline-start]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:ps-1.5 has-[>[data-wrapper]_[data-align=inline-start][data-wrapped~=input-group]]:[&>[data-wrapper]_input[data-wrapped~=input-group]]:ps-1.5 relative flex w-full min-w-0 items-center outline-none has-[>textarea]:h-auto",
);

export const InputGroup = (props: InputGroupProps) => {
  const { className, ...rest } = props;

  return (
    <InputGroupPrimitive className={cn(inputGroupVariants(), className)} role="group" {...rest} />
  );
};

const inputGroupAddonVariants = cva(
  "text-muted-foreground h-auto gap-2 py-1.5 text-sm font-medium group-data-[disabled=true]/input-group:opacity-50 [&>kbd]:rounded-[calc(var(--radius)-5px)] [&>svg:not([class*='size-'])]:size-4 flex cursor-text select-none items-center justify-center group-data-disabled/input-group:opacity-50 [:where(&_[popover])]:cursor-auto [:where(&_[popover])]:select-text [:where(&_[popover])]:font-normal",
  {
    defaultVariants: {
      align: "inline-start",
    },
    variants: {
      /**
       * Where it sits in the group: `inline-start` or `inline-end` beside the
       * field, `block-start` or `block-end` above or below it.
       */
      align: {
        "block-end":
          "px-2.5 pb-2 group-has-[>input]/input-group:pb-2 group-has-[>[data-wrapper]_input[data-wrapped~=input-group]]/input-group:pb-2 [.border-t]:pt-2 order-last w-full justify-start",
        "block-start":
          "px-2.5 pt-2 group-has-[>input]/input-group:pt-2 group-has-[>[data-wrapper]_input[data-wrapped~=input-group]]/input-group:pt-2 [.border-b]:pb-2 order-first w-full justify-start",
        "inline-end":
          "pe-2 has-[>button]:me-[-0.3rem] has-[>[data-wrapper]_button[data-wrapped~=input-group-addon]]:me-[-0.3rem] has-[>kbd]:me-[-0.15rem] order-last",
        "inline-start":
          "ps-2 has-[>button]:ms-[-0.3rem] has-[>[data-wrapper]_button[data-wrapped~=input-group-addon]]:ms-[-0.3rem] has-[>kbd]:ms-[-0.15rem] order-first",
      },
    },
  },
);

type AddonVariants = VariantProps<typeof inputGroupAddonVariants>;

export interface InputGroupAddonProps extends React.ComponentProps<"div"> {
  /**
   * Where it sits in the group: `inline-start` or `inline-end` beside the
   * field, `block-start` or `block-end` above or below it.
   *
   * @default "inline-start"
   */
  align?: Exclude<AddonVariants["align"], null>;
}

export const InputGroupAddon = (props: InputGroupAddonProps) => {
  const { className, align = "inline-start", ...rest } = props;

  return (
    <div
      className={cn(inputGroupAddonVariants({ align }), className)}
      data-align={align}
      data-slot="input-group-addon"
      {...rest}
    />
  );
};

export const inputGroupButtonVariants = cva("gap-2 text-sm flex items-center shadow-none", {
  defaultVariants: {
    size: "xs",
  },
  variants: {
    size: {
      "icon-sm": "size-8 p-0 has-[>svg]:p-0",
      "icon-xs": "size-6 rounded-[calc(var(--radius)-3px)] p-0 has-[>svg]:p-0",
      sm: "",
      xs: "h-6 gap-1 rounded-[calc(var(--radius)-3px)] px-1.5 [&>svg:not([class*='size-'])]:size-3.5",
    },
  },
});

type ButtonVariants = VariantProps<typeof inputGroupButtonVariants>;

export interface InputGroupButtonProps extends Omit<
  React.ComponentProps<typeof Button>,
  "size" | "type"
> {
  size?: Exclude<ButtonVariants["size"], null>;
  /** The button's type: `button` by default, so it never submits its form. */
  type?: "button" | "submit" | "reset";
}

export const InputGroupButton = (props: InputGroupButtonProps) => {
  const { className, type = "button", variant = "ghost", size = "xs", ...rest } = props;

  const variants = inputGroupButtonVariants({ size });

  return (
    <Button
      className={
        typeof className === "function"
          ? (state) => cn(variants, className(state))
          : cn(variants, className)
      }
      data-size={size}
      type={type}
      variant={variant}
      {...rest}
    />
  );
};

export const InputGroupText = (props: React.ComponentProps<"span">) => {
  const { className, ...rest } = props;

  return (
    <span
      className={cn(
        "text-muted-foreground gap-2 text-sm [&_svg:not([class*='size-'])]:size-4 flex items-center [&_svg]:pointer-events-none",
        className,
      )}
      data-slot="input-group-text"
      {...rest}
    />
  );
};

export const InputGroupInput = (props: React.ComponentProps<typeof Input>) => {
  const { className, ...rest } = props;

  return (
    <Input
      className={cn(
        "rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent flex-1",
        className,
      )}
      render={<input data-slot="input-group-control" />}
      {...rest}
    />
  );
};

export const InputGroupTextarea = (props: React.ComponentProps<typeof Textarea>) => {
  const { className, ...rest } = props;

  return (
    <Textarea
      className={cn(
        "rounded-none border-0 bg-transparent py-2 shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent flex-1 resize-none",
        className,
      )}
      render={<textarea data-slot="input-group-control" />}
      {...rest}
    />
  );
};
