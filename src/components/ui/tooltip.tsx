"use client";

import { renderElement } from "@ui-sdk/react/primitive";
import {
  TooltipArrow as TooltipArrowPrimitive,
  TooltipContent as TooltipContentPrimitive,
  Tooltip as TooltipPrimitive,
  TooltipTrigger as TooltipTriggerPrimitive,
  type TooltipTriggerState,
} from "@ui-sdk/react/tooltip";
import React from "react";
import { cn } from "#/lib/utils.ts";

/** shadcn/ui's shape: a class string and plain children, around UI SDK's part props. */
type WithClassName<T> = Omit<T, "className" | "children"> & {
  className?: string;
  children?: React.ReactNode;
};

interface Timing {
  /** How long it waits to close after the pointer leaves, in milliseconds. */
  closeDelay?: number;
  /**
   * How long it waits to open on hover, in milliseconds.
   *
   * @default 0
   */
  delay?: number;
}

const ProviderContext = React.createContext<Timing>({});

interface TooltipProviderProps extends Timing {
  children?: React.ReactNode;
  /**
   * Kept for the other bases' markup, and ignored: UI SDK opens a tooltip at
   * once within a moment of another closing.
   */
  timeout?: number;
}

/**
 * The delays of the tooltips inside, 0 by default. UI SDK needs no provider
 * to group them: once one is open, the next opens at once.
 */
export const TooltipProvider = (props: TooltipProviderProps) => {
  const { delay = 0, closeDelay, children } = props;
  const timing = React.useMemo(() => ({ closeDelay, delay }), [closeDelay, delay]);

  return <ProviderContext.Provider value={timing}>{children}</ProviderContext.Provider>;
};

/** Whether the content is `hidden`, which the trigger and the root follow. */
const HiddenContext = React.createContext<{
  hidden: boolean;
  setHidden: (hidden: boolean) => void;
} | null>(null);

/**
 * A short label or hint, shown when the pointer rests on its trigger or
 * keyboard focus reaches it: at once by default, or after a provider's
 * `delay`. UI SDK shows it in the browser's top layer from where it's
 * written, so it keeps that place's direction, theme and style.
 */
export const Tooltip = (props: React.ComponentProps<typeof TooltipPrimitive>) => {
  const { delay, closeDelay, disabled, ...rest } = props;
  const provider = React.useContext(ProviderContext);
  const [hidden, setHidden] = React.useState(false);
  const shared = React.useMemo(() => ({ hidden, setHidden }), [hidden]);

  return (
    <HiddenContext.Provider value={shared}>
      <TooltipPrimitive
        closeDelay={closeDelay ?? provider.closeDelay}
        delay={delay ?? provider.delay ?? 0}
        disabled={disabled || hidden}
        {...rest}
      />
    </HiddenContext.Provider>
  );
};

/**
 * The element the tooltip names or describes, usually a button. A link or
 * another element passed to `render` keeps its own role.
 */
export const TooltipTrigger = (props: React.ComponentProps<typeof TooltipTriggerPrimitive>) => {
  const { render, "aria-describedby": describedBy, ...rest } = props;
  const hidden = React.useContext(HiddenContext)?.hidden ?? false;

  // UI SDK's `aria-describedby` replaces the trigger's own: the two are
  // joined here, and while the content is hidden, nothing points at it.
  const rendered = (own: Record<string, unknown>, state: TooltipTriggerState) => {
    const { "aria-describedby": tip, "aria-labelledby": labelledBy, ...kept } = own;
    const describedByAll = [describedBy, hidden ? undefined : tip].filter(Boolean).join(" ");

    return renderElement(
      "button",
      {
        ...kept,
        "aria-describedby": describedByAll || undefined,
        "aria-labelledby": hidden ? rest["aria-labelledby"] : labelledBy,
      },
      render,
      state,
    );
  };

  return <TooltipTriggerPrimitive render={rendered} {...rest} />;
};

type TooltipContentProps = WithClassName<React.ComponentProps<typeof TooltipContentPrimitive>> & {
  /** Keeps the tooltip from opening, as a sidebar does while it's expanded. */
  hidden?: boolean;
};

/** The tooltip, placed against its trigger, with an arrow pointing at it. */
export const TooltipContent = (props: TooltipContentProps) => {
  const {
    className,
    side = "top",
    sideOffset = 4,
    align = "center",
    alignOffset = 0,
    collisionPadding = 8,
    hidden = false,
    children,
    ...rest
  } = props;
  const setHidden = React.useContext(HiddenContext)?.setHidden;

  React.useEffect(() => {
    setHidden?.(hidden);
  }, [hidden, setHidden]);

  // Not rendered while hidden, so it doesn't repeat the trigger's own name.
  if (hidden) {
    return null;
  }

  return (
    <TooltipContentPrimitive
      align={align}
      alignOffset={alignOffset}
      className={cn(
        "data-open:animate-in data-open:fade-in-0 data-open:zoom-in-95 data-[state=delayed-open]:animate-in data-[state=delayed-open]:fade-in-0 data-[state=delayed-open]:zoom-in-95 data-closed:animate-out data-closed:fade-out-0 data-closed:zoom-out-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs has-data-[slot=kbd]:pe-1.5 **:data-[slot=kbd]:relative **:data-[slot=kbd]:isolate **:data-[slot=kbd]:z-50 **:data-[slot=kbd]:rounded-sm data-[side=inline-start]:slide-in-from-end-2 data-[side=inline-end]:slide-in-from-start-2 z-50 w-fit max-w-xs origin-(--transform-origin) bg-foreground text-background transition-[opacity,scale]",
        className,
      )}
      collisionPadding={collisionPadding}
      side={side}
      sideOffset={sideOffset}
      {...rest}
    >
      {children}
      <TooltipArrow />
    </TooltipContentPrimitive>
  );
};

export const TooltipArrow = (
  props: WithClassName<React.ComponentProps<typeof TooltipArrowPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <TooltipArrowPrimitive
      className={cn(
        "size-2.5 translate-y-[calc(-50%-2px)] rotate-45 rounded-[2px] data-[side=inline-end]:top-1/2! data-[side=inline-end]:-start-1 data-[side=inline-end]:-translate-y-1/2 data-[side=inline-start]:top-1/2! data-[side=inline-start]:-end-1 data-[side=inline-start]:-translate-y-1/2 z-50 bg-foreground fill-foreground data-[side=bottom]:top-1 data-[side=left]:top-1/2! data-[side=right]:top-1/2! data-[side=left]:-right-1 data-[side=top]:-bottom-2.5 data-[side=right]:-left-1 data-[side=left]:-translate-y-1/2 data-[side=right]:-translate-y-1/2",
        className,
      )}
      {...rest}
    />
  );
};
