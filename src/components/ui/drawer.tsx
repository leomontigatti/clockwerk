import {
  DrawerBackdrop,
  DrawerClose,
  DrawerContent as DrawerContentPart,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import { XIcon } from "lucide-react";
import type { ReactNode } from "react";

import { buttonClass } from "#/components/ui/button.tsx";

export { Drawer, DrawerTrigger } from "@ui-sdk/react/drawer";

/** A sheet from the side of the screen, over the dimmed page. `title` names it. */
export function DrawerContent(props: { title: string; children: ReactNode }) {
  return (
    <>
      <DrawerBackdrop className="bg-black/30" />
      <DrawerContentPart className="bg-sidebar text-sidebar-foreground flex h-full w-72 max-w-[85vw] flex-col text-sm shadow-lg outline-none">
        <div className="flex h-12 shrink-0 items-center justify-between pr-2 pl-4">
          <DrawerTitle className="font-medium">{props.title}</DrawerTitle>
          <DrawerClose aria-label="Cerrar" className={buttonClass("ghost", "icon")}>
            <XIcon aria-hidden />
          </DrawerClose>
        </div>
        {props.children}
      </DrawerContentPart>
    </>
  );
}
