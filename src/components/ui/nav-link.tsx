import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import type { ReactNode } from "react";

/** The classes of a row in the app's menu, for another part drawn as one, such as a menu's trigger. */
export const navRowClass =
  "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-ring/50 flex w-full items-center gap-2 rounded-md p-2 text-left text-sm outline-none focus-visible:ring-3 [&_svg]:size-4 [&_svg]:shrink-0";

/**
 * A link in the app's menu, marked on its own page unless it is a `shortcut` to one
 * another row names. A button part, not a bare link: the assistant sees only UI SDK's parts.
 */
export function NavLink(props: {
  to: LinkProps["to"];
  onNavigate?: (() => void) | undefined;
  shortcut?: boolean;
  children: ReactNode;
}) {
  const marked =
    "aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold h-8 shrink-0";
  return (
    <Button
      className={`${navRowClass} ${props.shortcut ? "" : marked}`}
      render={<Link to={props.to} />}
      onClick={props.onNavigate}
    >
      {props.children}
    </Button>
  );
}
