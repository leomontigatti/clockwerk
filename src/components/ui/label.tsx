"use client";

import { Label as LabelPrimitive } from "@ui-sdk/react/label";
import type React from "react";
import { cn } from "#/lib/utils";

export type LabelProps = Omit<
  React.ComponentProps<typeof LabelPrimitive>,
  "className" | "children"
> & {
  className?: string;
  children?: React.ReactNode;
};

/*
 * UI SDK's label: by `htmlFor` or by wrapping, it names any control (a radio
 * group or a slider too, which a native label can't reach), and a press on
 * it reaches the control. Beside a disabled control (a native one, or UI
 * SDK's marked `data-disabled`) it can't be pressed; the style dims it.
 */
export const Label = (props: LabelProps) => {
  const { className, ...rest } = props;

  return (
    <LabelPrimitive
      className={cn(
        "gap-2 text-sm leading-none font-medium group-data-disabled:opacity-50 peer-disabled:opacity-50 [:where(.peer):disabled~[data-wrapper]_&[data-wrapped]]:opacity-50 peer-data-disabled:opacity-50 [:where(.peer)[data-disabled]~[data-wrapper]_&[data-wrapped]]:opacity-50 flex select-none items-center peer-disabled:cursor-not-allowed group-data-disabled:pointer-events-none peer-data-disabled:cursor-not-allowed",
        className,
      )}
      {...rest}
    />
  );
};
