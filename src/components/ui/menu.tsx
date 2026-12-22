import {
  MenuContent as MenuContentPart,
  MenuGroupLabel as MenuGroupLabelPart,
  MenuItem as MenuItemPart,
  MenuSeparator as MenuSeparatorPart,
} from "@ui-sdk/react/menu";
import type { ComponentProps } from "react";

import { popupClass, popupItemClass } from "#/components/ui/popup.ts";

export { Menu, MenuGroup, MenuTrigger } from "@ui-sdk/react/menu";

export function MenuContent(props: Omit<ComponentProps<typeof MenuContentPart>, "className">) {
  return <MenuContentPart className={`${popupClass} min-w-56`} {...props} />;
}

export function MenuGroupLabel(
  props: Omit<ComponentProps<typeof MenuGroupLabelPart>, "className">,
) {
  return <MenuGroupLabelPart className="text-muted-foreground px-1.5 py-1 text-xs" {...props} />;
}

export function MenuSeparator() {
  return <MenuSeparatorPart className="bg-border -mx-1 my-1 h-px" />;
}

/** One action of a menu, named by its text; `destructive` draws it in red. */
export function MenuItem({
  destructive = false,
  ...props
}: Omit<ComponentProps<typeof MenuItemPart>, "className"> & { destructive?: boolean }) {
  const tone = destructive
    ? "text-destructive data-highlighted:bg-destructive/10 data-highlighted:text-destructive dark:data-highlighted:bg-destructive/20"
    : "";
  return <MenuItemPart className={`${popupItemClass} ${tone}`} {...props} />;
}
