import {
  type ButtonActionDetails,
  Button as ButtonPrimitive,
  type ButtonState,
} from "@ui-sdk/react/button";
import { cva, type VariantProps } from "class-variance-authority";
import { Loader2Icon } from "lucide-react";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * A style draws the button through its hooks: the shape, the type, the
 * focus and the press, each variant's colors and each size.
 * What's written here holds in every style: a hit area of at least 44px
 * on coarse pointers, the press easing only the move (no color fades)
 * and nothing under reduced motion, disabled and pending states, and an
 * icon that never takes the pointer.
 */
export const buttonVariants = cva(
  "outline-none focus-visible:border-ring focus-visible:ring-ring/50 aria-invalid:ring-destructive/20 dark:aria-invalid:ring-destructive/40 aria-invalid:border-destructive dark:aria-invalid:border-destructive/50 rounded-lg border border-transparent bg-clip-padding text-sm font-medium focus-visible:ring-3 aria-invalid:ring-3 active:not-aria-[haspopup]:translate-y-px [&_svg:not([class*='size-'])]:size-4 group/button relative inline-flex shrink-0 select-none items-center justify-center whitespace-nowrap transition-[translate] pointer-coarse:after:absolute pointer-coarse:after:inset-x-[min(0px,calc((100%-2.75rem)/2))] pointer-coarse:after:inset-y-[min(0px,calc((100%-2.75rem)/2))] disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 data-[state=loading]:pointer-events-none data-disabled:pointer-events-none data-pending:pointer-events-auto data-pending:cursor-progress data-disabled:opacity-50 data-pending:opacity-100 motion-reduce:transition-none [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    defaultVariants: {
      clickEffect: true,
      pill: false,
      size: "default",
      variant: "default",
    },
    variants: {
      /** Off, a press doesn't move the button, whatever the style's press. */
      clickEffect: {
        false: "active:translate-none!",
        true: "",
      },
      pill: {
        false: "",
        true: "rounded-full",
      },
      size: {
        default:
          "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        icon: "size-8",
        "icon-lg": "size-9",
        /** shadcn.io's name for `icon`. */
        "icon-md": "size-8",
        "icon-sm":
          "size-7 rounded-[min(var(--radius-md),12px)] in-data-[slot=button-group]:rounded-lg",
        "icon-xl": "size-10 [&_svg:not([class*='size-'])]:size-5",
        "icon-xs":
          "size-6 rounded-[min(var(--radius-md),10px)] in-data-[slot=button-group]:rounded-lg [&_svg:not([class*='size-'])]:size-3",
        lg: "h-9 gap-1.5 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        /** shadcn.io's name for `default`. */
        md: "h-8 gap-1.5 px-2.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2",
        sm: "h-7 gap-1 rounded-[min(var(--radius-md),12px)] px-2.5 text-[0.8rem] in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3.5",
        xl: "gap-1.5 has-data-[icon=inline-end]:pe-2 has-data-[icon=inline-start]:ps-2 h-10 px-4 text-base",
        xs: "h-6 gap-1 rounded-[min(var(--radius-md),10px)] px-2 text-xs in-data-[slot=button-group]:rounded-lg has-data-[icon=inline-end]:pe-1.5 has-data-[icon=inline-start]:ps-1.5 [&_svg:not([class*='size-'])]:size-3",
      },
      variant: {
        default: "bg-primary text-primary-foreground hover:bg-primary/80",
        destructive:
          "bg-destructive/10 hover:bg-destructive/20 focus-visible:ring-destructive/20 dark:focus-visible:ring-destructive/40 dark:bg-destructive/20 text-destructive focus-visible:border-destructive/40 dark:hover:bg-destructive/30",
        ghost:
          "hover:bg-muted hover:text-foreground dark:hover:bg-muted/50 aria-expanded:bg-muted aria-expanded:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        outline:
          "border-border bg-background hover:bg-muted hover:text-foreground dark:bg-input/30 dark:border-input dark:hover:bg-input/50 aria-expanded:bg-muted aria-expanded:text-foreground",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-[color-mix(in_oklch,var(--secondary),var(--foreground)_5%)] aria-expanded:bg-secondary aria-expanded:text-secondary-foreground",
      },
    },
    compoundVariants: [{ pill: true, class: "rounded-full" }],
  },
);

type Variants = VariantProps<typeof buttonVariants>;

export interface ButtonProps extends Omit<
  React.ComponentProps<typeof ButtonPrimitive>,
  "className" | "onClick"
> {
  /** A class string, or one from the button's state (`pending`, `disabled`). */
  className?: string | ((state: ButtonState) => string | undefined);
  /**
   * Off, a press doesn't move the button, whatever the style's press.
   *
   * @default true
   */
  clickEffect?: boolean;
  /**
   * Shows a spinner over the label, which keeps its width and stays the
   * button's name: the button is busy and unavailable, but keeps focus.
   *
   * @default false
   */
  isLoading?: boolean;
  /**
   * Runs when the button is pressed. Return a Promise to keep it pending
   * (`data-pending`, busy, presses ignored) until it settles.
   * `details.source` says how it was pressed; a wrapper passing the click on
   * may leave it out.
   */
  onClick?: (event: React.MouseEvent<HTMLButtonElement>, details?: ButtonActionDetails) => unknown;
  /**
   * Fully round ends, whatever the style's radius.
   *
   * @default false
   */
  pill?: boolean;
  /**
   * The size: `xs` to `lg`, and the square `icon` sizes for a button that
   * holds only an icon.
   *
   * @default "default"
   */
  size?: Exclude<Variants["size"], null>;
  /**
   * The look: `default` (filled), `secondary`, `outline`, `ghost`,
   * `destructive` or `link`.
   *
   * @default "default"
   */
  variant?: Exclude<Variants["variant"], null>;
}

/** The label, hidden but measured and named, under a spinner. */
const loading = (label: React.ReactNode) => (
  <>
    <span className="inline-flex items-center gap-[inherit] opacity-0">{label}</span>
    <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
      <Loader2Icon className="animate-spin motion-reduce:animate-none" data-slot="spinner" />
    </span>
  </>
);

export const Button = (props: ButtonProps) => {
  const {
    className,
    variant = "default",
    size = "default",
    clickEffect = true,
    pill = false,
    isLoading = false,
    disabled = false,
    focusableWhenDisabled,
    onClick,
    children,
    ...rest
  } = props;
  const variants = buttonVariants({ clickEffect, pill, size, variant });
  let content = children;
  if (isLoading) {
    content =
      typeof children === "function"
        ? (state: ButtonState) => loading(children(state))
        : loading(children);
  }

  return (
    // UI SDK keeps a link passed to `render` a link, its role and `type`
    // included, and a Promise from `onClick` marks it pending itself.
    <ButtonPrimitive
      aria-busy={isLoading || undefined}
      className={
        typeof className === "function"
          ? (state) => cn(variants, className(state))
          : cn(variants, className)
      }
      data-pill={pill || undefined}
      data-size={size}
      data-state={isLoading ? "loading" : "idle"}
      data-variant={variant}
      disabled={disabled || isLoading}
      // Loading, it stays in the tab order (`aria-disabled`), so focus
      // doesn't drop to the page while it works.
      focusableWhenDisabled={focusableWhenDisabled ?? (isLoading && !disabled)}
      // Typed for a <button>, as on the other bases; a link rendered
      // through `render` gets the same handler.
      onClick={
        onClick &&
        ((event, details) => onClick(event as React.MouseEvent<HTMLButtonElement>, details))
      }
      {...rest}
    >
      {content}
    </ButtonPrimitive>
  );
};
