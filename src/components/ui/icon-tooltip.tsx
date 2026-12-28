import { Tooltip, TooltipContent, TooltipTrigger } from "@ui-sdk/react/tooltip";
import type { ComponentProps, ReactNode } from "react";

import { tooltipClassName } from "#/components/ui/popup.ts";

/** Says what a button with only an icon does, over it: `render` is the button, `children` its icon. */
export const IconTooltip = (props: {
  label: string;
  render: ComponentProps<typeof TooltipTrigger>["render"];
  children: ReactNode;
}) => (
  <Tooltip>
    <TooltipTrigger render={props.render}>{props.children}</TooltipTrigger>
    <TooltipContent className={tooltipClassName}>{props.label}</TooltipContent>
  </Tooltip>
);
