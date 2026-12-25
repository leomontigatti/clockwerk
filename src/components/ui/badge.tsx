import { mergeProps, type RenderProp, renderElement } from "@ui-sdk/react/primitive";
import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * A style draws the badge through its hooks: its shape and each variant's
 * colors. `info`, `success` and `warning` take the theme's status colors
 * in every style; `size` and `pill` hold in every style too.
 */
export const badgeVariants = cva(
  "focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 h-5 gap-1 rounded-4xl border border-transparent px-2 py-0.5 text-xs font-medium transition-all has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&>svg]:size-3! group/badge inline-flex w-fit shrink-0 items-center justify-center overflow-hidden whitespace-nowrap [&>svg]:pointer-events-none",
  {
    defaultVariants: {
      variant: "default",
    },
    variants: {
      pill: {
        false: "",
        true: "rounded-full",
      },
      size: {
        lg: "h-6.5 min-w-6.5 px-2 text-sm",
        md: "",
        sm: "h-5 min-w-5 px-1",
      },
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/80",
        destructive:
          "bg-destructive/10 [a]:hover:bg-destructive/20 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 text-destructive dark:bg-destructive/20",
        ghost: "hover:bg-muted hover:text-muted-foreground dark:hover:bg-muted/50",
        info: "border-info/20 bg-info/10 text-info-foreground focus-visible:border-info focus-visible:ring-info/50 [a&]:hover:bg-info/20",
        link: "text-primary underline-offset-4 hover:underline",
        outline: "border-border text-foreground [a]:hover:bg-muted [a]:hover:text-muted-foreground",
        secondary: "bg-secondary text-secondary-foreground [a]:hover:bg-secondary/80",
        success:
          "border-success/20 bg-success/10 text-success-foreground focus-visible:border-success focus-visible:ring-success/20 [a&]:hover:bg-success/20",
        warning:
          "border-warning/20 bg-warning/10 text-warning-foreground focus-visible:border-warning focus-visible:ring-warning/20 dark:focus-visible:ring-warning/40 [a&]:hover:bg-warning/20",
      },
    },
  },
);

type Variants = VariantProps<typeof badgeVariants>;

export type BadgeVariant = Exclude<Variants["variant"], null>;

export interface BadgeState {
  slot: "badge";
  variant: BadgeVariant;
}

export interface BadgeProps extends React.ComponentProps<"span"> {
  /**
   * Fully round ends, whatever the style's radius.
   *
   * @default false
   */
  pill?: boolean;
  /** Renders your own element, like a link, with the badge's props. */
  render?: RenderProp<BadgeState>;
  size?: Exclude<Variants["size"], null>;
  variant?: BadgeVariant;
}

export const Badge = (props: BadgeProps) => {
  const { className, variant = "default", size, pill, render, ...rest } = props;

  return renderElement(
    "span",
    mergeProps(
      { "data-slot": "badge", "data-variant": variant ?? undefined },
      { className: cn(badgeVariants({ pill, size, variant }), className) },
      rest,
    ),
    render,
    { slot: "badge", variant },
  );
};
