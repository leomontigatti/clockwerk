"use client";

import { isRTL } from "@ui-sdk/core";
import { mergeProps, type RenderProp, renderElement } from "@ui-sdk/react/primitive";
import { cva, type VariantProps } from "class-variance-authority";
import { PanelLeftIcon } from "lucide-react";
import React from "react";
import { cn } from "#/lib/utils.ts";
import { Button } from "#/components/ui/button.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Separator } from "#/components/ui/separator.tsx";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "#/components/ui/sheet.tsx";
import { Skeleton } from "#/components/ui/skeleton.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";

/*
 * shadcn's sidebar on UI SDK: a provider holding whether it's open, the
 * rail beside the page (a sheet on phones, UI SDK's dialog), and the
 * parts inside it. A style draws it through its hooks: the rail's surface
 * and its floating and inset variants, the page beside it, the header,
 * footer, groups and their labels, each menu row in its states (hovered,
 * the current page, a menu open from it), its sizes, actions and badges,
 * the nested rows and the skeleton. What's written here holds in every
 * style: the layout, the widths (`--sidebar-width`, `--sidebar-width-icon`),
 * collapsing off canvas or to icons, both reading directions, the rail's
 * tooltips while collapsed and a 44px hit area on touch screens.
 */

const SIDEBAR_COOKIE_NAME = "sidebar_state";
const SIDEBAR_COOKIE_MAX_AGE = 60 * 60 * 24 * 7;
const SIDEBAR_WIDTH = "16rem";
const SIDEBAR_WIDTH_MOBILE = "18rem";
const SIDEBAR_WIDTH_ICON = "3rem";
const SIDEBAR_KEYBOARD_SHORTCUT = "b";

/** Below `md`, where the sidebar is a sheet. */
const MOBILE_QUERY = "(max-width: 767px)";

const watchMobile = (onChange: () => void) => {
  const query = window.matchMedia(MOBILE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Whether the screen is narrower than `md`: false on the server and while hydrating. */
const useIsMobile = () =>
  React.useSyncExternalStore(
    watchMobile,
    () => window.matchMedia(MOBILE_QUERY).matches,
    () => false,
  );

/** An element's props with a `render` prop, as the other bases' `useRender` parts take. */
type RenderableProps<Tag extends keyof React.JSX.IntrinsicElements> = Omit<
  React.ComponentProps<Tag>,
  "className"
> & {
  className?: string;
  /** Renders your own element, like a link, with the part's props. */
  render?: RenderProp;
};

interface SidebarContextProps {
  /** The direction the sidebar's layout reads in, measured after mount. */
  dir: "ltr" | "rtl";
  isMobile: boolean;
  open: boolean;
  openMobile: boolean;
  setOpen: (open: boolean) => void;
  setOpenMobile: (open: boolean) => void;
  state: "expanded" | "collapsed";
  toggleSidebar: () => void;
}

const SidebarContext = React.createContext<SidebarContextProps | null>(null);

/**
 * The edge of the layout the rail sits on (`left`: its start, `right`: its
 * end), for the parts that open beside it.
 */
const SidebarPlacementContext = React.createContext<"left" | "right">("left");

export const useSidebar = () => {
  const context = React.useContext(SidebarContext);
  if (!context) {
    throw new Error("useSidebar must be used within a SidebarProvider.");
  }
  return context;
};

type SidebarProviderProps = React.ComponentProps<"div"> & {
  defaultOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
  open?: boolean;
  /**
   * Persist the desktop open state to a cookie.
   *
   * @default true
   */
  persist?: boolean;
  /**
   * Toggle the sidebar with ⌘B / Ctrl+B.
   *
   * @default true
   */
  shortcut?: boolean;
};

export const SidebarProvider = (props: SidebarProviderProps) => {
  const {
    defaultOpen = true,
    open: openProp,
    onOpenChange: setOpenProp,
    persist = true,
    shortcut = true,
    className,
    style,
    children,
    ...rest
  } = props;
  const isMobile = useIsMobile();
  const [openMobile, setOpenMobile] = React.useState(false);
  const wrapperRef = React.useRef<HTMLDivElement>(null);
  const [dir, setDir] = React.useState<"ltr" | "rtl">("ltr");

  // The internal state, unless `open` controls it.
  const [ownOpen, setOwnOpen] = React.useState(defaultOpen);
  const open = openProp ?? ownOpen;

  // The rail's classes place it on a logical edge (the layout's start or
  // end); a screen `side`, the phone Sheet and the collapsed rail's tooltips
  // need the reading direction, so read the one the wrapper is laid out in,
  // before the Sheet paints.
  // biome-ignore lint/correctness/useExhaustiveDependencies: re-read whenever the rail opens, closes or changes layout, the moments the side is used
  React.useLayoutEffect(() => {
    setDir(isRTL(wrapperRef.current ?? document.documentElement) ? "rtl" : "ltr");
  }, [isMobile, open, openMobile]);

  const setOpen = React.useCallback(
    (value: boolean | ((value: boolean) => boolean)) => {
      const next = typeof value === "function" ? value(open) : value;
      // `onOpenChange` alone only listens: without `open` the state is ours.
      if (openProp === undefined) {
        setOwnOpen(next);
      }
      setOpenProp?.(next);
      if (persist) {
        // biome-ignore lint/suspicious/noDocumentCookie: the open state, kept across reloads.
        document.cookie = `${SIDEBAR_COOKIE_NAME}=${next}; path=/; max-age=${SIDEBAR_COOKIE_MAX_AGE}`;
      }
    },
    [persist, openProp, setOpenProp, open],
  );

  const toggleSidebar = React.useCallback(
    () => (isMobile ? setOpenMobile((isOpen) => !isOpen) : setOpen((isOpen) => !isOpen)),
    [isMobile, setOpen],
  );

  React.useEffect(() => {
    if (!shortcut) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (
        event.key === SIDEBAR_KEYBOARD_SHORTCUT &&
        (event.metaKey || event.ctrlKey) &&
        // The same keys make text bold in a rich-text editor: leave them to
        // an editor that has handled them, and to the browser's own bold in
        // a contenteditable.
        !event.defaultPrevented &&
        !(event.target instanceof HTMLElement && event.target.isContentEditable)
      ) {
        event.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [shortcut, toggleSidebar]);

  // `data-state="expanded"` or `"collapsed"`, for the parts' classes.
  const state = open ? "expanded" : "collapsed";

  const contextValue = React.useMemo<SidebarContextProps>(
    () => ({
      dir,
      isMobile,
      open,
      openMobile,
      setOpen,
      setOpenMobile,
      state,
      toggleSidebar,
    }),
    [dir, state, open, setOpen, isMobile, openMobile, toggleSidebar],
  );

  return (
    <SidebarContext.Provider value={contextValue}>
      <div
        className={cn(
          "group/sidebar-wrapper relative flex min-h-svh w-full has-data-[variant=inset]:bg-sidebar",
          className,
        )}
        data-slot="sidebar-wrapper"
        ref={wrapperRef}
        style={
          {
            "--sidebar-width": SIDEBAR_WIDTH,
            "--sidebar-width-icon": SIDEBAR_WIDTH_ICON,
            ...style,
          } as React.CSSProperties
        }
        {...rest}
      >
        {children}
      </div>
    </SidebarContext.Provider>
  );
};

type SidebarProps = React.ComponentProps<"div"> & {
  /**
   * How it collapses: `offcanvas` slides it out, `icon` shrinks it to its
   * icons, `none` keeps it open.
   */
  collapsible?: "offcanvas" | "icon" | "none";
  /** The edge it's on: `inline-start` (the default) and `inline-end` follow the reading direction; `left` and `right` are the screen's edges, as in shadcn/ui. */
  side?: "inline-start" | "inline-end" | "left" | "right";
  variant?: "sidebar" | "floating" | "inset";
};

/**
 * The sidebar: a rail on wide screens, a Sheet on phones.
 *
 * @attr {"offcanvas" | "icon" | ""} data-collapsible While collapsed, how: its `collapsible`. Empty while expanded.
 */
export const Sidebar = (props: SidebarProps) => {
  const {
    side = "inline-start",
    variant = "sidebar",
    collapsible = "offcanvas",
    className,
    children,
    dir,
    ...rest
  } = props;
  const { dir: layoutDir, isMobile, state, openMobile, setOpenMobile } = useSidebar();
  // The layout's edge it's on, as `data-side` and the rail's logical classes
  // read it: `left` is the start, `right` the end. A screen side given
  // (`left`, `right`) is turned into one through the reading direction.
  let start = side === "inline-start";
  if (side === "left" || side === "right") {
    start = (side === "left") === (layoutDir === "ltr");
  }
  const placement = start ? "left" : "right";
  // The screen side of that edge, for the phone Sheet.
  const edge = start === (layoutDir === "ltr") ? "left" : "right";

  if (collapsible === "none") {
    return (
      <div
        className={cn(
          "flex h-full w-(--sidebar-width) flex-col bg-sidebar text-sidebar-foreground",
          className,
        )}
        data-slot="sidebar"
        dir={dir}
        {...rest}
      >
        {children}
      </div>
    );
  }

  if (isMobile) {
    return (
      <Sheet onOpenChange={setOpenMobile} open={openMobile}>
        <SheetContent
          className="w-(--sidebar-width) bg-sidebar p-0 text-sidebar-foreground [&>button]:hidden"
          data-mobile="true"
          data-sidebar="sidebar"
          dir={dir ?? layoutDir}
          showCloseButton={false}
          side={edge}
          style={
            {
              "--sidebar-width": SIDEBAR_WIDTH_MOBILE,
            } as React.CSSProperties
          }
        >
          <SheetHeader className="sr-only">
            <SheetTitle>Menú</SheetTitle>
            <SheetDescription>Las páginas de la aplicación.</SheetDescription>
          </SheetHeader>
          <div className="flex h-full w-full flex-col">
            <SidebarPlacementContext.Provider value={placement}>
              {children}
            </SidebarPlacementContext.Provider>
          </div>
        </SheetContent>
      </Sheet>
    );
  }

  return (
    <div
      className={cn(
        "group peer hidden text-sidebar-foreground md:block",
        // On the end edge the rail goes last in the row whatever its place in
        // the markup, so the room its gap keeps free is on that edge too.
        placement === "right" && "order-last",
      )}
      data-collapsible={state === "collapsed" ? collapsible : ""}
      data-side={placement}
      data-slot="sidebar"
      data-state={state}
      data-variant={variant}
      dir={dir}
    >
      {/* What keeps the sidebar's room free on desktop. */}
      <div
        className={cn(
          "transition-[width] duration-200 ease-linear relative w-(--sidebar-width) bg-transparent motion-reduce:transition-none",
          "group-data-[collapsible=offcanvas]:w-0",
          "group-data-[side=right]:rotate-180",
          variant === "floating" || variant === "inset"
            ? "group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4)))]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon)",
        )}
        data-slot="sidebar-gap"
      />
      <div
        className={cn(
          "absolute inset-y-0 z-10 hidden h-full w-(--sidebar-width) transition-[inset-inline-start,inset-inline-end,width] duration-200 ease-linear data-[side=left]:start-0 data-[side=right]:end-0 data-[side=left]:group-data-[collapsible=offcanvas]:start-[calc(var(--sidebar-width)*-1)] data-[side=right]:group-data-[collapsible=offcanvas]:end-[calc(var(--sidebar-width)*-1)] motion-reduce:transition-none md:flex",
          // The floating and inset variants' padding.
          variant === "floating" || variant === "inset"
            ? "p-2 group-data-[collapsible=icon]:w-[calc(var(--sidebar-width-icon)+(--spacing(4))+2px)]"
            : "group-data-[collapsible=icon]:w-(--sidebar-width-icon) group-data-[side=right]:border-s group-data-[side=left]:border-e",
          className,
        )}
        data-side={placement}
        data-slot="sidebar-container"
        {...rest}
      >
        <div
          className="bg-sidebar group-data-[variant=floating]:ring-sidebar-border group-data-[variant=floating]:rounded-lg group-data-[variant=floating]:shadow-sm group-data-[variant=floating]:ring-1 flex size-full flex-col"
          data-sidebar="sidebar"
          data-slot="sidebar-inner"
        >
          <SidebarPlacementContext.Provider value={placement}>
            {children}
          </SidebarPlacementContext.Provider>
        </div>
      </div>
    </div>
  );
};

/** Opens and closes the sidebar (a sheet on phones). */
export const SidebarTrigger = (props: React.ComponentProps<typeof Button>) => {
  const { className, onClick, ...rest } = props;
  const { toggleSidebar } = useSidebar();

  return (
    <Button
      className={cn("", className)}
      data-sidebar="trigger"
      onClick={(event, details) => {
        onClick?.(event, details);
        toggleSidebar();
      }}
      // Its own slot, which pages look the trigger up by to focus it.
      render={<button data-slot="sidebar-trigger" type="button" />}
      size="icon-sm"
      variant="ghost"
      {...rest}
    >
      <PanelLeftIcon aria-hidden="true" className="rtl:rotate-180" />
      <span className="sr-only">Abrir menú</span>
    </Button>
  );
};

/**
 * The rail's edge: pressing it opens or closes the sidebar. Out of the tab
 * order, as the trigger and ⌘B do the same from the keyboard.
 */
export const SidebarRail = (props: React.ComponentProps<"button">) => {
  const { className, onClick, ...rest } = props;
  const { toggleSidebar } = useSidebar();

  return (
    <button
      aria-label="Abrir o cerrar el menú"
      className={cn(
        "hover:after:bg-sidebar-border absolute inset-y-0 z-20 hidden w-4 transition-all ease-linear after:absolute after:inset-y-0 after:start-1/2 after:w-[2px] group-data-[side=right]:start-0 group-data-[side=left]:-end-4 sm:flex ltr:-translate-x-1/2 rtl:translate-x-1/2",
        "in-data-[side=left]:cursor-w-resize in-data-[side=right]:cursor-e-resize",
        "[[data-side=left][data-state=collapsed]_&]:cursor-e-resize [[data-side=right][data-state=collapsed]_&]:cursor-w-resize",
        "group-data-[collapsible=offcanvas]:translate-x-0 hover:group-data-[collapsible=offcanvas]:bg-sidebar group-data-[collapsible=offcanvas]:after:start-full motion-reduce:transition-none",
        "[[data-side=left][data-collapsible=offcanvas]_&]:-end-2",
        "[[data-side=right][data-collapsible=offcanvas]_&]:-start-2",
        className,
      )}
      data-sidebar="rail"
      data-slot="sidebar-rail"
      onClick={(event) => {
        onClick?.(event);
        toggleSidebar();
      }}
      tabIndex={-1}
      title="Abrir o cerrar el menú"
      type="button"
      {...rest}
    />
  );
};

/** The page beside the sidebar: a raised surface of its own with the `inset` variant. */
export const SidebarInset = (props: React.ComponentProps<"main">) => {
  const { className, ...rest } = props;

  return (
    <main
      className={cn(
        "bg-background md:peer-data-[variant=inset]:m-2 md:peer-data-[variant=inset]:ms-0 md:peer-data-[variant=inset]:rounded-xl md:peer-data-[variant=inset]:shadow-sm md:peer-data-[variant=inset]:peer-data-[state=collapsed]:ms-2 relative flex w-full flex-1 flex-col",
        className,
      )}
      data-slot="sidebar-inset"
      {...rest}
    />
  );
};

export const SidebarInput = (props: React.ComponentProps<typeof Input>) => {
  const { className, ...rest } = props;

  return (
    <Input
      className={cn("bg-background h-8 w-full shadow-none", className)}
      data-sidebar="input"
      {...rest}
    />
  );
};

export const SidebarHeader = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn("gap-2 p-2 flex flex-col", className)}
      data-sidebar="header"
      data-slot="sidebar-header"
      {...rest}
    />
  );
};

export const SidebarFooter = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn("gap-2 p-2 flex flex-col", className)}
      data-sidebar="footer"
      data-slot="sidebar-footer"
      {...rest}
    />
  );
};

export const SidebarSeparator = (props: React.ComponentProps<typeof Separator>) => {
  const { className, ...rest } = props;

  return (
    <Separator
      className={cn("bg-sidebar-border mx-2 w-auto", className)}
      data-sidebar="separator"
      {...rest}
    />
  );
};

/** The scrolling middle, between the header and the footer. */
export const SidebarContent = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "no-scrollbar gap-0 flex min-h-0 flex-1 flex-col overflow-auto group-data-[collapsible=icon]:overflow-hidden",
        className,
      )}
      data-sidebar="content"
      data-slot="sidebar-content"
      {...rest}
    />
  );
};

export const SidebarGroup = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn("p-2 relative flex w-full min-w-0 flex-col", className)}
      data-sidebar="group"
      data-slot="sidebar-group"
      {...rest}
    />
  );
};

/** A group's heading; it fades away while the sidebar is collapsed to icons. */
export const SidebarGroupLabel = (props: RenderableProps<"div">) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "div",
    mergeProps(
      { "data-sidebar": "group-label", "data-slot": "sidebar-group-label" },
      {
        className: cn(
          "text-sidebar-foreground/70 ring-sidebar-ring h-8 rounded-md px-2 text-xs font-medium transition-[margin,opacity] duration-200 ease-linear group-data-[collapsible=icon]:-mt-8 group-data-[collapsible=icon]:opacity-0 focus-visible:ring-2 [&>svg]:size-4 flex shrink-0 items-center focus-visible:outline-hidden motion-reduce:transition-none [&>svg]:shrink-0",
          className,
        ),
      },
      rest,
    ),
    render,
  );
};

export const SidebarGroupAction = (props: RenderableProps<"button">) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "button",
    mergeProps(
      {
        "data-sidebar": "group-action",
        "data-slot": "sidebar-group-action",
        type: render ? undefined : "button",
      },
      {
        className: cn(
          "text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground absolute top-3.5 end-3 w-5 rounded-md p-0 focus-visible:ring-2 [&>svg]:size-4 pointer-coarse:after:block! flex aspect-square items-center justify-center transition-transform after:absolute after:-inset-2 pointer-coarse:after:-inset-3 focus-visible:outline-hidden group-data-[collapsible=icon]:hidden md:after:hidden [&>svg]:shrink-0",
          className,
        ),
      },
      rest,
    ),
    render,
  );
};

export const SidebarGroupContent = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn("text-sm w-full", className)}
      data-sidebar="group-content"
      data-slot="sidebar-group-content"
      {...rest}
    />
  );
};

export const SidebarMenu = (props: React.ComponentProps<"ul">) => {
  const { className, ...rest } = props;

  return (
    <ul
      className={cn("gap-0 flex w-full min-w-0 flex-col", className)}
      data-sidebar="menu"
      data-slot="sidebar-menu"
      {...rest}
    />
  );
};

export const SidebarMenuItem = (props: React.ComponentProps<"li">) => {
  const { className, ...rest } = props;

  return (
    <li
      className={cn("group/menu-item relative", className)}
      data-sidebar="menu-item"
      data-slot="sidebar-menu-item"
      {...rest}
    />
  );
};

export const sidebarMenuButtonVariants = cva(
  "ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground data-open:hover:bg-sidebar-accent data-open:hover:text-sidebar-accent-foreground gap-2 rounded-md p-2 text-start text-sm transition-[width,height,padding] group-has-data-[sidebar=menu-action]/menu-item:pe-8 group-data-[collapsible=icon]:size-8! group-data-[collapsible=icon]:p-2! focus-visible:ring-2 data-active:font-medium peer/menu-button group/menu-button flex w-full items-center overflow-hidden focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 motion-reduce:transition-none [&>span:last-child]:truncate [&_svg]:size-4 [&_svg]:shrink-0",
  {
    defaultVariants: {
      size: "default",
      variant: "default",
    },
    variants: {
      size: {
        default: "h-8 text-sm",
        lg: "h-12 text-sm group-data-[collapsible=icon]:p-0!",
        sm: "h-7 text-xs",
      },
      variant: {
        default: "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
        outline:
          "bg-background hover:bg-sidebar-accent hover:text-sidebar-accent-foreground shadow-[0_0_0_1px_var(--sidebar-border)] hover:shadow-[0_0_0_1px_var(--sidebar-accent)]",
      },
    },
  },
);

type SidebarMenuButtonVariants = VariantProps<typeof sidebarMenuButtonVariants>;

type SidebarMenuButtonProps = RenderableProps<"button"> & {
  /**
   * Whether the button is the current page: highlighted, and `data-active`.
   */
  isActive?: boolean;
  /**
   * The tooltip it shows while the sidebar is collapsed to icons: its text,
   * or the tooltip's props.
   */
  tooltip?: string | React.ComponentProps<typeof TooltipContent>;
  size?: Exclude<SidebarMenuButtonVariants["size"], null>;
  variant?: Exclude<SidebarMenuButtonVariants["variant"], null>;
};

/**
 * A row of the sidebar's menu: a button, or your link through `render`.
 * Collapsed to icons, its `tooltip` names it beside the rail.
 */
export const SidebarMenuButton = (props: SidebarMenuButtonProps) => {
  const {
    render,
    isActive = false,
    variant = "default",
    size = "default",
    tooltip,
    className,
    ...rest
  } = props;
  const { dir, isMobile, state } = useSidebar();
  const placement = React.useContext(SidebarPlacementContext);
  // Tooltips open away from the rail: toward the layout's end from a start
  // rail, in screen terms for the reading direction.
  const away = (placement === "left") === (dir === "ltr") ? "right" : "left";
  // Off while the rail is expanded, where the button shows its own label.
  const off = state !== "collapsed" || isMobile;
  const button = renderElement(
    "button",
    mergeProps(
      {
        "data-active": isActive ? "" : undefined,
        "data-sidebar": "menu-button",
        "data-size": size ?? "default",
        "data-slot": "sidebar-menu-button",
        type: render ? undefined : "button",
      },
      {
        className: cn(sidebarMenuButtonVariants({ size, variant }), className),
      },
      rest,
    ),
    tooltip ? <TooltipTrigger render={render} /> : render,
  );

  if (!tooltip) {
    return button;
  }

  const content = typeof tooltip === "string" ? { children: tooltip } : tooltip;

  return (
    <Tooltip disabled={off}>
      {button}
      <TooltipContent align="center" hidden={off} side={away} {...content} />
    </Tooltip>
  );
};

type SidebarMenuActionProps = RenderableProps<"button"> & {
  /**
   * Hides the action until its menu item is hovered or focused, or its menu
   * is open. Always shown below `md`.
   */
  showOnHover?: boolean;
};

/** A button at a row's end, like a row's menu. */
export const SidebarMenuAction = (props: SidebarMenuActionProps) => {
  const { className, render, showOnHover = false, ...rest } = props;

  return renderElement(
    "button",
    mergeProps(
      {
        "data-sidebar": "menu-action",
        "data-slot": "sidebar-menu-action",
        type: render ? undefined : "button",
      },
      {
        className: cn(
          "text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground peer-hover/menu-button:text-sidebar-accent-foreground absolute top-1.5 end-1 aspect-square w-5 rounded-md p-0 peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1 focus-visible:ring-2 [&>svg]:size-4 pointer-coarse:after:block! flex items-center justify-center transition-transform after:absolute after:-inset-2 pointer-coarse:after:-inset-3 focus-visible:outline-hidden group-data-[collapsible=icon]:hidden md:after:hidden [&>svg]:shrink-0",
          showOnHover &&
            "pointer-coarse:opacity-100! group-focus-within/menu-item:opacity-100 group-hover/menu-item:opacity-100 aria-expanded:opacity-100 peer-data-active/menu-button:text-sidebar-accent-foreground md:opacity-0",
          className,
        ),
      },
      rest,
    ),
    render,
  );
};

/** A count or a short status at a row's end. */
export const SidebarMenuBadge = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "text-sidebar-foreground peer-hover/menu-button:text-sidebar-accent-foreground peer-data-active/menu-button:text-sidebar-accent-foreground absolute end-1 h-5 min-w-5 rounded-md px-1 text-xs font-medium peer-data-[size=default]/menu-button:top-1.5 peer-data-[size=lg]/menu-button:top-2.5 peer-data-[size=sm]/menu-button:top-1 pointer-events-none flex select-none items-center justify-center tabular-nums group-data-[collapsible=icon]:hidden",
        className,
      )}
      data-sidebar="menu-badge"
      data-slot="sidebar-menu-badge"
      {...rest}
    />
  );
};

/** The same width for a seed on the server and in the browser: 50 to 90%. */
const widthOf = (seed: string) => {
  let hash = 0;
  for (const char of seed) {
    hash = (hash * 31 + char.charCodeAt(0)) % 9973;
  }
  return `${50 + (hash % 41)}%`;
};

type SidebarMenuSkeletonProps = React.ComponentProps<"div"> & {
  /** Draws an icon placeholder before the text line. */
  showIcon?: boolean;
};

/** A row while its menu loads: a line of its own width, the same on the server. */
export const SidebarMenuSkeleton = (props: SidebarMenuSkeletonProps) => {
  const { className, showIcon = false, ...rest } = props;
  const width = widthOf(React.useId());

  return (
    <div
      className={cn("h-8 gap-2 rounded-md px-2 flex items-center", className)}
      data-sidebar="menu-skeleton"
      data-slot="sidebar-menu-skeleton"
      {...rest}
    >
      {showIcon ? (
        <Skeleton className="size-4 rounded-md" data-sidebar="menu-skeleton-icon" />
      ) : null}
      <Skeleton
        className="h-4 max-w-(--skeleton-width) flex-1"
        data-sidebar="menu-skeleton-text"
        style={{ "--skeleton-width": width } as React.CSSProperties}
      />
    </div>
  );
};

/** A row's own rows, under it; hidden while the sidebar is collapsed to icons. */
export const SidebarMenuSub = (props: React.ComponentProps<"ul">) => {
  const { className, ...rest } = props;

  return (
    <ul
      className={cn(
        "border-sidebar-border mx-3.5 translate-x-px gap-1 border-s px-2.5 py-0.5 group-data-[collapsible=icon]:hidden flex in-data-[collapsible=icon]:hidden min-w-0 flex-col",
        className,
      )}
      data-sidebar="menu-sub"
      data-slot="sidebar-menu-sub"
      {...rest}
    />
  );
};

export const SidebarMenuSubItem = (props: React.ComponentProps<"li">) => {
  const { className, ...rest } = props;

  return (
    <li
      className={cn("group/menu-sub-item relative", className)}
      data-sidebar="menu-sub-item"
      data-slot="sidebar-menu-sub-item"
      {...rest}
    />
  );
};

type SidebarMenuSubButtonProps = RenderableProps<"a"> & {
  /**
   * Whether the button is the current page: highlighted, and `data-active`.
   */
  isActive?: boolean;
  size?: "sm" | "md";
};

/** A nested row: a link, or your own element through `render`. */
export const SidebarMenuSubButton = (props: SidebarMenuSubButtonProps) => {
  const { render, size = "md", isActive = false, className, ...rest } = props;

  return renderElement(
    "a",
    mergeProps(
      {
        "data-active": isActive ? "" : undefined,
        "data-sidebar": "menu-sub-button",
        "data-size": size,
        "data-slot": "sidebar-menu-sub-button",
      },
      {
        className: cn(
          "text-sidebar-foreground ring-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground active:bg-sidebar-accent active:text-sidebar-accent-foreground [&>svg]:text-sidebar-accent-foreground data-active:bg-sidebar-accent data-active:text-sidebar-accent-foreground h-7 gap-2 rounded-md px-2 focus-visible:ring-2 data-[size=md]:text-sm data-[size=sm]:text-xs [&>svg]:size-4 flex min-w-0 -translate-x-px items-center overflow-hidden focus-visible:outline-hidden disabled:pointer-events-none disabled:opacity-50 aria-disabled:pointer-events-none aria-disabled:opacity-50 group-data-[collapsible=icon]:hidden [&>span:last-child]:truncate [&>svg]:shrink-0",
          className,
        ),
      },
      rest,
    ),
    render,
  );
};
