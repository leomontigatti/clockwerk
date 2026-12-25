import { Separator as SeparatorPrimitive } from "@ui-sdk/react/separator";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * UI SDK's separator: `role="separator"` with its `aria-orientation`, or
 * `role="none"` when it's `decorative`, a line only drawn. Its length and
 * which way it runs hold in every style, and so does its CanvasText line in
 * forced colors (which would otherwise paint its background away; it's
 * important because a style's `dark:` tint outranks a plain media rule); the
 * line's color and any margin are the style's.
 */

export type SeparatorProps = Omit<React.ComponentProps<typeof SeparatorPrimitive>, "className"> & {
  className?: string;
};

export const Separator = (props: SeparatorProps) => {
  const { className, orientation = "horizontal", ...rest } = props;

  return (
    <SeparatorPrimitive
      className={cn(
        "bg-border shrink-0 data-horizontal:h-px data-horizontal:w-full data-vertical:w-px data-vertical:self-stretch forced-colors:bg-[CanvasText]! forced-colors:forced-color-adjust-none",
        orientation === "vertical" ? "h-full w-px" : "h-px w-full",
        className,
      )}
      orientation={orientation}
      {...rest}
    />
  );
};
