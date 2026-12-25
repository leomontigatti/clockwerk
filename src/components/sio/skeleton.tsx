import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * A placeholder in the shape of what's loading: give it the size (and a
 * `rounded-full` for an avatar). It pulses, CSS only, and holds still under
 * reduced motion; the fill and the corners are the style's. Hidden from
 * assistive technology: say what's loading on the region around it
 * (`aria-busy`) instead.
 */
export const Skeleton = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      aria-hidden="true"
      className={cn("bg-muted rounded-md animate-pulse motion-reduce:animate-none", className)}
      data-slot="skeleton"
      {...rest}
    />
  );
};
