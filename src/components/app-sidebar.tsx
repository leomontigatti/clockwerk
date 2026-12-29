import { useQuery } from "@tanstack/react-query";
import {
  CarIcon,
  FileTextIcon,
  HandshakeIcon,
  MessageCircleIcon,
  MessagesSquareIcon,
  MonitorIcon,
  StoreIcon,
  UsersIcon,
} from "lucide-react";

import { ConnectionDot, connectionCopy, connectionTones } from "#/components/grimstroke-state.tsx";
import { AccountMenu } from "#/components/ui/account-menu.tsx";
import { CornerDot, MainMenu, MenuLink } from "#/components/ui/sidebar.tsx";
import { toast } from "#/components/ui/toast.ts";
import { useGrimstroke } from "#/hooks/use-grimstroke.ts";
import { unreadQuery } from "#/lib/inbox-queries.ts";
import { errorClass, log } from "#/lib/log.ts";
import { startNewSession } from "#/lib/session-change.ts";
import { signOut } from "#/server/sign-in.functions.ts";

// What the app's frame shows: the member's account, the pages and the office computer.

async function leave() {
  try {
    await signOut();
  } catch (error) {
    log.error("sign-out", "a sign-out threw", { error: errorClass(error) });
    toast.destructive("No pudimos cerrar la sesión. Probá de nuevo.");
    return;
  }
  startNewSession("/ingresar");
}

export const MemberMenu = ({
  viewer,
}: {
  viewer: { name: string; email: string; organizationName: string };
}) => (
  <AccountMenu
    organization={viewer.organizationName}
    icon={StoreIcon}
    member={viewer}
    onSignOut={() => void leave()}
  />
);

export function AppMenu() {
  // Asked for once the page is up: no page waits for it.
  const { data: unread = 0 } = useQuery(unreadQuery());
  return (
    <MainMenu
      groups={[
        {
          label: "General",
          items: [
            {
              label: "Conversaciones",
              to: "/conversaciones",
              icon: MessagesSquareIcon,
              count: { value: unread, words: "sin leer" },
            },
            { label: "Oportunidades", to: "/oportunidades", icon: HandshakeIcon },
            { label: "Clientes", to: "/clientes", icon: UsersIcon },
            { label: "Vehículos", to: "/vehiculos", icon: CarIcon },
            { label: "Presupuestos", to: "/presupuestos", icon: FileTextIcon },
            { label: "WhatsApp", to: "/whatsapp", icon: MessageCircleIcon },
          ],
        },
      ]}
    />
  );
}

/** The office computer's state, on every screen, opening the page that connects it. */
export function OfficeComputerLink() {
  const { connection } = useGrimstroke();
  const { label } = connectionCopy[connection];
  return (
    <MenuLink
      to="/whatsapp"
      isShortcut
      icon={MonitorIcon}
      label="Computadora"
      note={label}
      aside={
        <>
          <ConnectionDot connection={connection} />
          <span className="text-xs text-muted-foreground">{label}</span>
        </>
      }
      dot={<CornerDot className={connectionTones[connection]} />}
    />
  );
}
