import { type RenderProp, renderElement } from "@ui-sdk/react/primitive";
import { cva, type VariantProps } from "class-variance-authority";
import type * as React from "react";

import { cn } from "#/lib/utils";

/*
 * A quiet line in a conversation: a status ("Thinking…"), a day, a
 * divider. `separator` rules it on both sides of the text, `border` under
 * it. Render it as a button or a link to make it act. The structure is
 * written here; the type, rules and colors are the style's.
 */

const markerVariants = cva(
  "gap-2 text-sm text-muted-foreground [a]:hover:text-foreground [a]:underline-offset-3 [a]:underline [&_svg:not([class*='size-'])]:size-4 min-h-4 text-start group/marker relative flex w-full items-center",
  {
    variants: {
      variant: {
        border: "border-b border-border pb-2",
        default: "",
        separator:
          "before:h-px before:min-w-0 before:flex-1 before:bg-border after:h-px after:min-w-0 after:flex-1 after:bg-border before:me-1 after:ms-1",
      },
    },
  },
);

interface MarkerState {
  slot: "marker";
  variant: VariantProps<typeof markerVariants>["variant"];
}

/**
 * @attr {"default" | "border" | "separator"} data-variant Mirrors `variant`.
 */
function Marker({
  className,
  variant = "default",
  render,
  ...props
}: React.ComponentProps<"div"> &
  VariantProps<typeof markerVariants> & {
    /** Renders your own element, like a link, with the marker's props. */
    render?: RenderProp<MarkerState>;
  }) {
  return renderElement(
    "div",
    {
      "data-slot": "marker",
      "data-variant": variant ?? undefined,
      ...props,
      className: cn(markerVariants({ variant }), className),
    },
    render,
    { slot: "marker", variant },
  );
}

function MarkerIcon({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      className={cn("size-4 [&_svg:not([class*='size-'])]:size-4 shrink-0", className)}
      data-slot="marker-icon"
      {...props}
    />
  );
}

function MarkerContent({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      className={cn(
        "group-data-[variant=separator]/marker:flex-none group-data-[variant=separator]/marker:text-center *:[a]:hover:text-foreground *:[a]:underline *:[a]:underline-offset-3 wrap-break-word min-w-0",
        className,
      )}
      data-slot="marker-content"
      {...props}
    />
  );
}

export { Marker, MarkerContent, MarkerIcon, markerVariants };
