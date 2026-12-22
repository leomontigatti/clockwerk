import {
  DrawerBackdrop,
  DrawerContent as DrawerContentPart,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import type { ReactNode } from "react";

export { Drawer, DrawerTrigger } from "@ui-sdk/react/drawer";

/** A sheet from the side of the screen, over the dimmed page. `title` names it and is not shown. */
export function DrawerContent(props: { title: string; children: ReactNode }) {
  return (
    <>
      <DrawerBackdrop className="bg-black/30" />
      <DrawerContentPart className="bg-sidebar text-sidebar-foreground flex h-full w-72 max-w-[85vw] flex-col text-sm shadow-lg outline-none">
        <DrawerTitle className="sr-only">{props.title}</DrawerTitle>
        {props.children}
      </DrawerContentPart>
    </>
  );
}
