"use client";

import {
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  Dialog as DialogPrimitive,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { XIcon } from "lucide-react";
import type React from "react";
import { cn } from "#/lib/utils.ts";
import { Button } from "#/components/sio/button.tsx";

/** shadcn/ui's shape: a class string and plain children, around UI SDK's part props. */
type WithClassName<T> = Omit<T, "className" | "children"> & {
  className?: string;
  children?: React.ReactNode;
};

export type SheetProps = React.ComponentProps<typeof DialogPrimitive> & {
  /** The other bases' name for `closeOnOutsidePress={false}`. */
  disablePointerDismissal?: boolean;
};

/** A dialog that slides in from an edge of the screen. */
export const Sheet = (props: SheetProps) => {
  const { disablePointerDismissal, closeOnOutsidePress, ...rest } = props;

  return (
    <DialogPrimitive
      closeOnOutsidePress={
        disablePointerDismissal === undefined ? closeOnOutsidePress : !disablePointerDismissal
      }
      {...rest}
    />
  );
};

export const SheetTrigger = DialogTrigger;

export const SheetClose = DialogClose;

/**
 * Kept for the other bases' markup. UI SDK shows the backdrop and content in
 * the browser's top layer from where they're written, so they keep that
 * place's direction, theme and style, and there's nothing to portal.
 */
export const SheetPortal = (props: { children?: React.ReactNode }) => <>{props.children}</>;

export const SheetOverlay = (props: WithClassName<React.ComponentProps<typeof DialogBackdrop>>) => {
  const { className, ...rest } = props;

  return (
    <DialogBackdrop
      className={cn(
        "bg-black/10 supports-backdrop-filter:backdrop-blur-xs fixed inset-0 z-50 transition-opacity duration-150 data-ending-style:opacity-0 data-starting-style:opacity-0 motion-reduce:transition-none",
        className,
      )}
      {...rest}
    />
  );
};

/** Where it's held: against its edge, the full length of it. */
const SIDES = [
  "data-[side=bottom]:inset-x-0 data-[side=bottom]:top-auto data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto",
  "data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:bottom-auto data-[side=top]:h-auto",
  "data-[side=left]:inset-y-0 data-[side=left]:right-auto data-[side=left]:left-0 data-[side=left]:h-full",
  "data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:left-auto data-[side=right]:h-full",
];

/** It comes in from its edge, 2.5rem, and leaves the same way. */
const MOTION =
  "data-[side=left]:data-ending-style:translate-x-[-2.5rem] data-[side=left]:data-starting-style:translate-x-[-2.5rem] data-[side=right]:data-ending-style:translate-x-[2.5rem] data-[side=right]:data-starting-style:translate-x-[2.5rem] data-[side=bottom]:data-ending-style:translate-y-[2.5rem] data-[side=bottom]:data-starting-style:translate-y-[2.5rem] data-[side=top]:data-ending-style:translate-y-[-2.5rem] data-[side=top]:data-starting-style:translate-y-[-2.5rem] data-ending-style:opacity-0 data-starting-style:opacity-0";

interface SheetContentProps extends WithClassName<React.ComponentProps<typeof DialogContent>> {
  /**
   * Show close button at the top right corner
   *
   * @default true
   */
  showCloseButton?: boolean;
  /**
   * Edge of the screen where the sheet appears.
   *
   * @default "right"
   */
  side?: "top" | "right" | "bottom" | "left";
}

/**
 * The sheet, over its backdrop. UI SDK traps focus in it, closes it on
 * Escape or a press outside, and returns focus to what opened it.
 */
export const SheetContent = (props: SheetContentProps) => {
  const { className, children, side = "right", showCloseButton = true, ...rest } = props;

  return (
    <>
      <SheetOverlay />
      <DialogContent
        className={cn(
          "bg-popover text-popover-foreground gap-4 bg-clip-padding text-sm shadow-lg transition duration-200 ease-in-out data-[side=bottom]:inset-x-0 data-[side=bottom]:bottom-0 data-[side=bottom]:h-auto data-[side=bottom]:border-t data-[side=left]:inset-y-0 data-[side=left]:left-0 data-[side=left]:h-full data-[side=left]:w-3/4 data-[side=left]:border-r data-[side=right]:inset-y-0 data-[side=right]:right-0 data-[side=right]:h-full data-[side=right]:w-3/4 data-[side=right]:border-l data-[side=top]:inset-x-0 data-[side=top]:top-0 data-[side=top]:h-auto data-[side=top]:border-b data-[side=left]:sm:max-w-sm data-[side=right]:sm:max-w-sm fixed z-50 flex flex-col outline-none",
          SIDES,
          MOTION,
          className,
        )}
        data-side={side}
        {...rest}
      >
        {children}
        {showCloseButton ? (
          <SheetClose
            render={<Button className="absolute end-3 top-3 z-10" size="icon-sm" variant="ghost" />}
          >
            <XIcon aria-hidden="true" />
            <span className="sr-only">Close</span>
          </SheetClose>
        ) : null}
      </DialogContent>
    </>
  );
};

interface SheetHeaderProps extends React.ComponentProps<"div"> {
  /**
   * The description of the sheet
   */
  description?: string;
  /**
   * The title of the sheet
   */
  title?: string;
}

export const SheetHeader = (props: SheetHeaderProps) => {
  const { className, title, description, children, ...rest } = props;

  return (
    <div className={cn("gap-0.5 p-4 flex flex-col", className)} data-slot="sheet-header" {...rest}>
      {title ? <SheetTitle>{title}</SheetTitle> : null}
      {description ? <SheetDescription>{description}</SheetDescription> : null}
      {!title && typeof children === "string" ? <SheetTitle>{children}</SheetTitle> : children}
    </div>
  );
};

export const SheetFooter = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn("gap-2 p-4 mt-auto flex flex-col", className)}
      data-slot="sheet-footer"
      {...rest}
    />
  );
};

export const SheetTitle = (props: WithClassName<React.ComponentProps<typeof DialogTitle>>) => {
  const { className, ...rest } = props;

  return (
    <DialogTitle
      className={cn("text-foreground text-base font-medium font-heading", className)}
      {...rest}
    />
  );
};

export const SheetDescription = (
  props: WithClassName<React.ComponentProps<typeof DialogDescription>>,
) => {
  const { className, ...rest } = props;

  return <DialogDescription className={cn("text-muted-foreground text-sm", className)} {...rest} />;
};
