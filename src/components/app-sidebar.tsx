import { Link } from "@tanstack/react-router";
import { Button as NavButton } from "@ui-sdk/react/button";
import {
  ChevronsUpDownIcon,
  LogOutIcon,
  MenuIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  MonitorIcon,
  StoreIcon,
} from "lucide-react";
import { useState } from "react";

import { ConnectionDot, connectionCopy } from "#/components/grimstroke-state.tsx";
import { buttonClass } from "#/components/ui/button.tsx";
import { Drawer, DrawerContent, DrawerTrigger } from "#/components/ui/drawer.tsx";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuSeparator,
  MenuTrigger,
} from "#/components/ui/menu.tsx";
import { useGrimstroke } from "#/hooks/use-grimstroke.ts";
import { errorClass, log } from "#/lib/log.ts";
import { startNewSession } from "#/lib/session-change.ts";
import { signOut } from "#/server/sign-in.functions.ts";

interface Viewer {
  name: string;
  email: string;
  organizationName: string;
}

const row =
  "hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-ring/50 flex w-full items-center gap-2 rounded-md p-2 text-left text-sm outline-none focus-visible:ring-3 [&_svg]:size-4 [&_svg]:shrink-0";

/** The organization, opening the signed-in member's account: who they are, and the way out. */
function AccountMenu({ viewer }: { viewer: Viewer }) {
  const [failed, setFailed] = useState(false);

  async function leave() {
    setFailed(false);
    try {
      await signOut();
    } catch (error) {
      log.error("sign-out", "a sign-out threw", { error: errorClass(error) });
      setFailed(true);
      return;
    }
    startNewSession("/ingresar");
  }

  return (
    <>
      <Menu>
        <MenuTrigger className={`${row} data-open:bg-sidebar-accent h-12`}>
          <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-full">
            <StoreIcon aria-hidden />
          </span>
          <span className="truncate font-semibold">{viewer.organizationName}</span>
          <ChevronsUpDownIcon aria-hidden className="ml-auto" />
        </MenuTrigger>
        <MenuContent>
          <MenuGroup>
            <MenuGroupLabel>
              <span className="text-foreground block truncate text-sm font-medium">
                {viewer.name}
              </span>
              <span className="block truncate">{viewer.email}</span>
            </MenuGroupLabel>
          </MenuGroup>
          <MenuSeparator />
          <MenuItem value="sign-out" destructive onClick={() => void leave()}>
            <LogOutIcon aria-hidden />
            Cerrar sesión
          </MenuItem>
        </MenuContent>
      </Menu>
      {failed && (
        <p role="alert" className="text-destructive px-2">
          No pudimos cerrar la sesión. Probá de nuevo.
        </p>
      )}
    </>
  );
}

/** The office computer's state, on every screen, opening the page that connects it. */
function OfficeComputerLink({ onNavigate }: { onNavigate?: (() => void) | undefined }) {
  const { connection } = useGrimstroke();
  return (
    <NavButton className={`${row} mt-auto`} render={<Link to="/whatsapp" />} onClick={onNavigate}>
      <MonitorIcon aria-hidden />
      <span className="flex-1">Computadora</span> <ConnectionDot connection={connection} />
      <span className="text-muted-foreground text-xs whitespace-nowrap">
        {connectionCopy[connection].label}
      </span>
    </NavButton>
  );
}

function Navigation({ viewer, onNavigate }: { viewer: Viewer; onNavigate?: () => void }) {
  return (
    <div className="flex min-w-0 flex-1 flex-col gap-2 p-2">
      <AccountMenu viewer={viewer} />
      <nav className="flex flex-col gap-1">
        {/* A button part, not a bare link: the assistant sees only UI SDK's parts. */}
        <NavButton
          className={`${row} aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold h-8`}
          render={<Link to="/conversaciones" />}
          onClick={onNavigate}
        >
          <MessagesSquareIcon aria-hidden />
          Conversaciones
        </NavButton>
        <NavButton
          className={`${row} aria-[current=page]:bg-sidebar-accent aria-[current=page]:font-semibold h-8`}
          render={<Link to="/whatsapp" />}
          onClick={onNavigate}
        >
          <MessageCircleIcon aria-hidden />
          WhatsApp
        </NavButton>
      </nav>
      <OfficeComputerLink onNavigate={onNavigate} />
    </div>
  );
}

/** The app's menu, beside every screen; on a phone, `MobileNavigation` opens it instead. */
export function AppSidebar({ viewer }: { viewer: Viewer }) {
  return (
    <aside className="text-sidebar-foreground sticky top-0 flex h-svh w-60 shrink-0 max-md:hidden">
      <Navigation viewer={viewer} />
    </aside>
  );
}

/** The button that opens the app's menu on a phone. */
export function MobileNavigation({ viewer }: { viewer: Viewer }) {
  const [open, setOpen] = useState(false);
  return (
    <Drawer side="left" open={open} onOpenChange={setOpen}>
      <DrawerTrigger
        aria-label="Abrir menú"
        className={`${buttonClass("ghost", "icon")} md:hidden`}
      >
        <MenuIcon aria-hidden />
      </DrawerTrigger>
      <DrawerContent title="Menú">
        <Navigation viewer={viewer} onNavigate={() => setOpen(false)} />
      </DrawerContent>
    </Drawer>
  );
}
