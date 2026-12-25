"use client";

import {
  MenuCheckboxItem,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuItemIndicator,
  Menu as MenuPrimitive,
  MenuRadioGroup,
  MenuRadioItem,
  MenuSeparator,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { renderElement } from "@ui-sdk/react/primitive";
import { CheckIcon, ChevronRightIcon } from "lucide-react";
import React from "react";
import { cn } from "#/lib/utils.ts";

/** shadcn/ui's shape: a class string and plain children, around UI SDK's part props. */
type WithClassName<T> = Omit<T, "className" | "children"> & {
  className?: string;
  children?: React.ReactNode;
};

type MenuSide = NonNullable<React.ComponentProps<typeof MenuContent>["side"]>;

/** The other bases' logical side names, which older UI SDK releases spell `start` and `end`. */
type DropdownMenuSide = MenuSide | "inline-start" | "inline-end";

const logicalSide = (side: DropdownMenuSide): MenuSide => {
  if (side === "inline-start") {
    return "start";
  }
  if (side === "inline-end") {
    return "end";
  }
  return side;
};

export const DropdownMenu = MenuPrimitive;

/**
 * Kept for the other bases' markup. UI SDK shows a menu in the browser's top
 * layer from where it's written, and a submenu inside its parent, so there's
 * nothing to portal.
 */
export const DropdownMenuPortal = (props: { children?: React.ReactNode }) => <>{props.children}</>;

export const DropdownMenuTrigger = MenuTrigger;

type DropdownMenuContentProps = WithClassName<
  Omit<React.ComponentProps<typeof MenuContent>, "side">
> & {
  side?: DropdownMenuSide;
};

/**
 * The menu, placed against its trigger. UI SDK moves through it with the
 * arrow keys, Home and End and typeahead, and closes it on Escape, Tab or a
 * press outside, focus back on the trigger.
 */
export const DropdownMenuContent = (props: DropdownMenuContentProps) => {
  const {
    align = "start",
    alignOffset = 0,
    side = "bottom",
    sideOffset = 4,
    collisionPadding = 8,
    className,
    ...rest
  } = props;

  return (
    <MenuContent
      align={align}
      alignOffset={alignOffset}
      className={cn(
        "data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 ring-foreground/10 bg-popover text-popover-foreground min-w-32 rounded-lg p-1 shadow-md ring-1 duration-100 data-[side=inline-start]:slide-in-from-end-2 data-[side=inline-end]:slide-in-from-start-2 z-50 max-h-(--available-height) w-(--anchor-width) max-w-[calc(100vw-2rem)] origin-(--transform-origin) overflow-y-auto overflow-x-hidden overscroll-contain outline-none transition-[opacity,scale] data-closed:overflow-hidden",
        className,
      )}
      collisionPadding={collisionPadding}
      side={logicalSide(side)}
      sideOffset={sideOffset}
      {...rest}
    />
  );
};

/**
 * The group a label names. UI SDK's `MenuGroupLabel` names the nearest radio
 * group even from a plain group inside it, so a group within a radio group
 * (one labelled group per provider, around one value) wires its own label.
 */
type GroupScope =
  | { kind: "radio" }
  | {
      kind: "group";
      /** Inside a radio group, at any depth. */
      inRadio: boolean;
      labelId: string;
      setLabelled: (labelled: boolean) => void;
    };

const GroupContext = React.createContext<GroupScope | null>(null);

const radioScope: GroupScope = { kind: "radio" };

export const DropdownMenuGroup = (props: React.ComponentProps<typeof MenuGroup>) => {
  const parent = React.useContext(GroupContext);
  const inRadio = parent?.kind === "radio" || (parent?.kind === "group" && parent.inRadio);
  const labelId = React.useId();
  const [labelled, setLabelled] = React.useState(false);
  const scope = React.useMemo<GroupScope>(
    () => ({ inRadio, kind: "group", labelId, setLabelled }),
    [inRadio, labelId],
  );

  return (
    <GroupContext.Provider value={scope}>
      <MenuGroup {...(inRadio && labelled ? { "aria-labelledby": labelId } : {})} {...props} />
    </GroupContext.Provider>
  );
};

export const DropdownMenuGroupLabel = (
  props: WithClassName<React.ComponentProps<typeof MenuGroupLabel>> & {
    /** Indents it to line up with items that have an icon or indicator. */
    inset?: boolean;
  },
) => {
  const { className, inset, render, ...rest } = props;
  const scope = React.useContext(GroupContext);
  const label = cn(
    "text-muted-foreground px-1.5 py-1 text-xs font-medium data-inset:ps-7",
    className,
  );
  const own = scope?.kind === "group" && scope.inRadio ? scope : null;

  React.useLayoutEffect(() => {
    if (!own) {
      return;
    }
    own.setLabelled(true);
    return () => own.setLabelled(false);
  }, [own]);

  if (own) {
    return renderElement(
      "div",
      {
        className: label,
        "data-inset": inset || undefined,
        "data-slot": "menu-group-label",
        ...rest,
        id: own.labelId,
      },
      render,
    );
  }

  // UI SDK's group label names its group and needs one; shadcn/ui's label
  // also stands alone at the top of a menu, as Radix's does.
  return scope ? (
    <MenuGroupLabel className={label} data-inset={inset || undefined} render={render} {...rest} />
  ) : (
    <div
      className={label}
      data-inset={inset || undefined}
      data-slot="dropdown-menu-label"
      {...(rest as React.ComponentProps<"div">)}
    />
  );
};

export const DropdownMenuLabel = DropdownMenuGroupLabel;

/**
 * An action. UI SDK's own `destructive` and `variant="destructive"` both
 * mark it (`data-destructive`, `data-variant`), and its own `shortcut` shows
 * the keys at its end, as `DropdownMenuShortcut` does.
 */
export const DropdownMenuItem = (
  props: WithClassName<React.ComponentProps<typeof MenuItem>> & {
    /** Indents it to line up with items that have an icon or indicator. */
    inset?: boolean;
    variant?: "default" | "destructive";
  },
) => {
  const { className, inset, variant = "default", destructive, ...rest } = props;
  const dangerous = destructive ?? variant === "destructive";

  return (
    <MenuItem
      className={cn(
        "focus:bg-accent focus:text-accent-foreground data-hovered:bg-accent data-hovered:text-accent-foreground data-highlighted:bg-accent data-highlighted:text-accent-foreground data-[variant=destructive]:text-destructive data-[variant=destructive]:focus:bg-destructive/10 dark:data-[variant=destructive]:focus:bg-destructive/20 data-[variant=destructive]:focus:text-destructive data-[variant=destructive]:*:[svg]:text-destructive not-data-[variant=destructive]:focus:**:text-accent-foreground not-data-[variant=destructive]:data-hovered:**:text-accent-foreground not-data-[variant=destructive]:data-highlighted:**:text-accent-foreground gap-1.5 rounded-md px-1.5 py-1 text-sm data-inset:ps-7 [&_svg:not([class*='size-'])]:size-4 *:data-[slot=menu-shortcut]:text-xs *:data-[slot=menu-shortcut]:tracking-widest *:data-[slot=menu-shortcut]:text-muted-foreground group/dropdown-menu-item relative flex cursor-default select-none items-center outline-hidden data-disabled:pointer-events-none data-disabled:opacity-50 *:data-[slot=menu-shortcut]:ms-auto [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      data-inset={inset || undefined}
      data-variant={dangerous ? "destructive" : "default"}
      destructive={dangerous}
      {...rest}
    />
  );
};

export const DropdownMenuSub = MenuSub;

export const DropdownMenuSubTrigger = (
  props: WithClassName<React.ComponentProps<typeof MenuSubTrigger>> & {
    /** Indents it to line up with items that have an icon or indicator. */
    inset?: boolean;
  },
) => {
  const { className, inset, children, ...rest } = props;

  return (
    <MenuSubTrigger
      className={cn(
        "focus:bg-accent focus:text-accent-foreground data-hovered:bg-accent data-hovered:text-accent-foreground data-highlighted:bg-accent data-highlighted:text-accent-foreground data-open:bg-accent data-open:text-accent-foreground not-data-[variant=destructive]:focus:**:text-accent-foreground not-data-[variant=destructive]:data-hovered:**:text-accent-foreground not-data-[variant=destructive]:data-highlighted:**:text-accent-foreground gap-1.5 rounded-md px-1.5 py-1 text-sm data-inset:ps-7 [&_svg:not([class*='size-'])]:size-4 flex cursor-default select-none items-center outline-hidden data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      data-inset={inset || undefined}
      {...rest}
    >
      {children}
      <ChevronRightIcon aria-hidden="true" className="ms-auto rtl:rotate-180" />
    </MenuSubTrigger>
  );
};

/** A submenu, beside its trigger; Right opens it and Left closes it (mirrored in RTL). */
export const DropdownMenuSubContent = (props: DropdownMenuContentProps) => {
  const {
    align = "start",
    alignOffset = -7,
    side = "end",
    sideOffset = 2,
    collisionPadding = 8,
    className,
    ...rest
  } = props;

  return (
    <MenuSubContent
      align={align}
      alignOffset={alignOffset}
      className={cn(
        "data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 ring-foreground/10 bg-popover text-popover-foreground min-w-32 rounded-lg p-1 shadow-md ring-1 duration-100 data-[side=inline-start]:slide-in-from-end-2 data-[side=inline-end]:slide-in-from-start-2 min-w-[96px] shadow-lg z-50 max-h-(--available-height) w-auto max-w-[calc(100vw-2rem)] origin-(--transform-origin) overflow-y-auto overflow-x-hidden overscroll-contain outline-none transition-[opacity,scale] data-closed:overflow-hidden",
        className,
      )}
      collisionPadding={collisionPadding}
      side={logicalSide(side)}
      sideOffset={sideOffset}
      {...rest}
    />
  );
};

type DropdownMenuCheckboxItemProps = WithClassName<
  Omit<React.ComponentProps<typeof MenuCheckboxItem>, "value">
> & {
  /** Indents it to line up with items that have an icon or indicator. */
  inset?: boolean;
  /** Names the item in the menu's `onCheckedChange`; a generated id without one. */
  value?: string;
};

export const DropdownMenuCheckboxItem = (props: DropdownMenuCheckboxItemProps) => {
  const { className, children, inset, value, ...rest } = props;
  const id = React.useId();

  return (
    <MenuCheckboxItem
      className={cn(
        "focus:bg-accent focus:text-accent-foreground data-hovered:bg-accent data-hovered:text-accent-foreground data-highlighted:bg-accent data-highlighted:text-accent-foreground focus:**:text-accent-foreground gap-1.5 rounded-md py-1 pe-8 ps-1.5 text-sm data-inset:ps-7 [&_svg:not([class*='size-'])]:size-4 relative flex cursor-default select-none items-center outline-hidden data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      data-inset={inset || undefined}
      value={value ?? id}
      {...rest}
    >
      <span className="absolute end-2 flex items-center justify-center pointer-events-none">
        <MenuItemIndicator>
          <CheckIcon aria-hidden="true" />
        </MenuItemIndicator>
      </span>
      {children}
    </MenuCheckboxItem>
  );
};

export const DropdownMenuRadioGroup = <T extends string = string>(
  props: React.ComponentProps<typeof MenuRadioGroup<T>>,
) => (
  <GroupContext.Provider value={radioScope}>
    <MenuRadioGroup<T> {...props} />
  </GroupContext.Provider>
);

export const DropdownMenuRadioItem = (
  props: WithClassName<React.ComponentProps<typeof MenuRadioItem>> & {
    /** Indents it to line up with items that have an icon or indicator. */
    inset?: boolean;
  },
) => {
  const { className, children, inset, ...rest } = props;

  return (
    <MenuRadioItem
      className={cn(
        "focus:bg-accent focus:text-accent-foreground data-hovered:bg-accent data-hovered:text-accent-foreground data-highlighted:bg-accent data-highlighted:text-accent-foreground focus:**:text-accent-foreground gap-1.5 rounded-md py-1 pe-8 ps-1.5 text-sm data-inset:ps-7 [&_svg:not([class*='size-'])]:size-4 relative flex cursor-default select-none items-center outline-hidden data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      data-inset={inset || undefined}
      {...rest}
    >
      <span className="absolute end-2 flex items-center justify-center pointer-events-none">
        <MenuItemIndicator>
          <CheckIcon aria-hidden="true" />
        </MenuItemIndicator>
      </span>
      {children}
    </MenuRadioItem>
  );
};

export const DropdownMenuSeparator = (
  props: WithClassName<React.ComponentProps<typeof MenuSeparator>>,
) => {
  const { className, ...rest } = props;

  return <MenuSeparator className={cn("bg-border -mx-1 my-1 h-px", className)} {...rest} />;
};

export const DropdownMenuShortcut = (props: React.ComponentProps<"span">) => {
  const { className, ...rest } = props;

  return (
    <span
      className={cn(
        "text-muted-foreground group-focus/dropdown-menu-item:text-accent-foreground group-data-hovered/dropdown-menu-item:text-accent-foreground group-data-highlighted/dropdown-menu-item:text-accent-foreground ms-auto text-xs tracking-widest",
        className,
      )}
      data-slot="dropdown-menu-shortcut"
      {...rest}
    />
  );
};
