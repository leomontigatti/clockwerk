/** The surface of a popup, and how it enters and leaves. */
export const popupClass =
  "bg-popover text-popover-foreground ring-foreground/10 z-50 max-h-(--available-height) min-w-36 origin-(--transform-origin) overflow-y-auto rounded-lg p-1 text-sm shadow-md ring-1 transition-[opacity,scale] duration-100 outline-none data-starting-style:scale-95 data-starting-style:opacity-0 data-ending-style:scale-95 data-ending-style:opacity-0";

/** A row of a popup's list. */
export const popupItemClass =
  "data-highlighted:bg-accent data-highlighted:text-accent-foreground flex items-center gap-1.5 rounded-md px-1.5 py-1 outline-none select-none data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0";
