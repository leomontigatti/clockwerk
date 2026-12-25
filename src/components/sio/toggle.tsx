"use client";

import { Toggle as TogglePrimitive } from "@ui-sdk/react/toggle";
import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * UI SDK's toggle: a button that stays pressed (`aria-pressed`, and
 * `data-pressed` while it is), never a submit. Inside a `ToggleGroup` the
 * group decides whether it's pressed, and a disabled one stays focusable
 * with `aria-disabled`, so the arrow keys still reach it. A style draws it
 * through its hooks: the shape and the type, each variant and each size.
 * What's written here holds in every style: a hit area of at least 44px on
 * coarse pointers, the disabled state, and an icon that never takes the
 * pointer.
 */
export const toggleVariants = cva(
  "hover:bg-muted focus-visible:ring-[3px] hover:text-foreground aria-pressed:bg-muted focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive data-[state=on]:bg-muted gap-1 rounded-lg text-sm font-medium transition-all [&_svg:not([class*='size-'])]:size-4 group/toggle relative inline-flex items-center justify-center whitespace-nowrap outline-none pointer-coarse:after:absolute pointer-coarse:after:inset-x-[min(0px,calc((100%-2.75rem)/2))] pointer-coarse:after:inset-y-[min(0px,calc((100%-2.75rem)/2))] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default:
          "h-8 min-w-8 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        lg: "h-9 min-w-9 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        /** shadcn.io's name for `default`. */
        md: "h-8 min-w-8 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        sm: "h-7 min-w-7 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3.5",
      },
      variant: {
        default: "bg-transparent",
        /** shadcn.io's name for `default`. */
        ghost: "bg-transparent",
        outline: "border-input hover:bg-muted border bg-transparent",
      },
    },
  },
);

type Variants = VariantProps<typeof toggleVariants>;

export interface ToggleProps extends Omit<
  React.ComponentProps<typeof TogglePrimitive>,
  "className" | "children"
> {
  children?: React.ReactNode;
  className?: string;
  size?: Exclude<Variants["size"], null>;
  variant?: Exclude<Variants["variant"], null>;
}

export const Toggle = (props: ToggleProps) => {
  const { variant = "default", size = "default", className, ...rest } = props;

  return <TogglePrimitive className={cn(toggleVariants({ size, variant }), className)} {...rest} />;
};

/** A toggle's label and icon, side by side (the other bases' markup). */
export const ToggleIndicator = (props: React.ComponentProps<"span">) => {
  const { className, children, ...rest } = props;

  return (
    <span
      className={cn("flex items-center gap-2", className)}
      data-slot="toggle-indicator"
      {...rest}
    >
      {children}
    </span>
  );
};
