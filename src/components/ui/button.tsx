import { Button as ButtonPart } from "@ui-sdk/react/button";
import type { ComponentProps } from "react";

const base =
  "inline-flex shrink-0 items-center justify-center rounded-lg border border-transparent bg-clip-padding text-sm font-medium whitespace-nowrap transition-all outline-none select-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 active:not-aria-[haspopup]:translate-y-px data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0";

const variants = {
  default: "bg-primary text-primary-foreground hover:bg-primary/80",
  ghost: "hover:bg-muted hover:text-foreground dark:hover:bg-muted/50",
  link: "text-primary underline-offset-4 hover:underline",
};

const sizes = {
  default: "h-8 gap-1.5 px-2.5",
  icon: "size-8",
  row: "w-full gap-3 p-2 text-left whitespace-normal aria-pressed:bg-muted",
  line: "min-w-0 flex-1 gap-3 py-3 text-left hover:bg-transparent",
};

/** The classes of a button, for another part drawn as one, such as a drawer's trigger. */
export function buttonClass(
  variant: keyof typeof variants = "default",
  size: keyof typeof sizes = "default",
) {
  return `${base} ${variants[variant]} ${sizes[size]}`;
}

/** Runs an action or, with a link in `render`, goes somewhere. One showing only an icon takes an `aria-label`. */
export function Button({
  variant,
  size,
  ...props
}: Omit<ComponentProps<typeof ButtonPart>, "className"> & {
  variant?: keyof typeof variants;
  size?: keyof typeof sizes;
}) {
  return <ButtonPart className={buttonClass(variant, size)} {...props} />;
}
