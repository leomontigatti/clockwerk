import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { Button as ButtonPart } from "@ui-sdk/react/button";
import {
  CarIcon,
  ChevronsUpDownIcon,
  FileTextIcon,
  LogOutIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  MonitorIcon,
  StoreIcon,
  UsersIcon,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { ConnectionDot, connectionCopy } from "#/components/grimstroke-state.tsx";
import { useVariant } from "#/components/prototype/switcher.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuGroupLabel,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
} from "#/components/ui/sidebar.tsx";
import { useGrimstroke } from "#/hooks/use-grimstroke.ts";
import { useMenuClosesOnNavigation } from "#/hooks/use-menu-closes-on-navigation.ts";
import { errorClass, log } from "#/lib/log.ts";
import { startNewSession } from "#/lib/session-change.ts";
import { signOut } from "#/server/sign-in.functions.ts";

interface Viewer {
  name: string;
  email: string;
  organizationName: string;
}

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
    <SidebarMenu>
      <SidebarMenuItem>
        <DropdownMenu>
          <SidebarMenuButton size="lg" render={<DropdownMenuTrigger />}>
            <span className="bg-primary text-primary-foreground flex size-8 items-center justify-center rounded-full">
              <StoreIcon aria-hidden />
            </span>
            <span className="truncate font-semibold">{viewer.organizationName}</span>
            <ChevronsUpDownIcon aria-hidden className="ml-auto" />
          </SidebarMenuButton>
          <DropdownMenuContent>
            <DropdownMenuGroup>
              <DropdownMenuGroupLabel>
                <span className="text-foreground block truncate text-sm">{viewer.name}</span>
                <span className="block truncate font-normal">{viewer.email}</span>
              </DropdownMenuGroupLabel>
            </DropdownMenuGroup>
            <DropdownMenuSeparator />
            <DropdownMenuItem value="sign-out" variant="destructive" onClick={() => void leave()}>
              <LogOutIcon aria-hidden />
              Cerrar sesión
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {failed && (
          <p role="alert" className="text-destructive px-2 text-sm">
            No pudimos cerrar la sesión. Probá de nuevo.
          </p>
        )}
      </SidebarMenuItem>
    </SidebarMenu>
  );
}

/**
 * A link in the app's menu, marked on its own page unless it is a `shortcut` to one
 * another row names. A button part, not a bare link: the assistant sees only UI SDK's parts.
 */
function NavLink(props: { to: LinkProps["to"]; shortcut?: boolean; children: ReactNode }) {
  const marked =
    "aria-[current=page]:bg-sidebar-accent aria-[current=page]:text-sidebar-accent-foreground aria-[current=page]:font-semibold";
  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        className={props.shortcut ? "" : marked}
        render={<ButtonPart render={<Link to={props.to} />} />}
      >
        {props.children}
      </SidebarMenuButton>
    </SidebarMenuItem>
  );
}

/** The office computer's state, on every screen, opening the page that connects it. */
function OfficeComputerLink() {
  const { connection } = useGrimstroke();
  return (
    <NavLink to="/whatsapp" shortcut>
      <MonitorIcon aria-hidden />
      <span className="flex-1">Computadora</span> <ConnectionDot connection={connection} />
      <span className="text-muted-foreground text-xs whitespace-nowrap">
        {connectionCopy[connection].label}
      </span>
    </NavLink>
  );
}

/** The app's menu: beside every screen or, on a phone, a sheet its header's button opens. */
export function AppSidebar({ viewer }: { viewer: Viewer }) {
  useMenuClosesOnNavigation();
  const variant = useVariant();
  return (
    <Sidebar variant="inset" role="complementary" className="fixed h-svh">
      <SidebarHeader>
        <AccountMenu viewer={viewer} />
      </SidebarHeader>
      <SidebarContent>
        <nav>
          <SidebarGroup>
            <SidebarMenu className="gap-1">
              <NavLink to="/conversaciones">
                <MessagesSquareIcon aria-hidden />
                <span>Conversaciones</span>
              </NavLink>
              <NavLink to="/clientes">
                <UsersIcon aria-hidden />
                <span>{variant === "C" ? "Clientes y vehículos" : "Clientes"}</span>
              </NavLink>
              {variant === "A" && (
                <NavLink to="/vehiculos">
                  <CarIcon aria-hidden />
                  <span>Vehículos</span>
                </NavLink>
              )}
              <NavLink to="/presupuestos">
                <FileTextIcon aria-hidden />
                <span>Presupuestos</span>
              </NavLink>
              <NavLink to="/whatsapp">
                <MessageCircleIcon aria-hidden />
                <span>WhatsApp</span>
              </NavLink>
            </SidebarMenu>
          </SidebarGroup>
        </nav>
      </SidebarContent>
      <SidebarFooter>
        <SidebarMenu>
          <OfficeComputerLink />
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
