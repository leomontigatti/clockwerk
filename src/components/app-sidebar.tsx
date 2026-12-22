import { Link } from "@tanstack/react-router";
import { LogOutIcon, MessagesSquareIcon } from "lucide-react";
import { useState } from "react";

import { errorClass, log } from "#/lib/log.ts";
import { startNewSession } from "#/lib/session-change.ts";
import { signOut } from "#/server/sign-in.functions.ts";

interface Viewer {
  name: string;
  email: string;
  organizationName: string;
}

const item = "hover:bg-sidebar-accent flex h-8 items-center gap-2 rounded-md px-2 [&_svg]:size-4";

/** The app's menu: the organization, the screens, and who is signed in. */
export function AppSidebar({ viewer }: { viewer: Viewer }) {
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
    <aside className="bg-sidebar text-sidebar-foreground flex shrink-0 flex-col gap-4 border-r p-2 text-sm md:w-60">
      <p className="px-2 pt-2 font-semibold">{viewer.organizationName}</p>
      <nav className="flex flex-1 flex-col gap-1">
        <Link
          to="/conversaciones"
          className={item}
          activeProps={{ className: "bg-sidebar-accent font-medium" }}
        >
          <MessagesSquareIcon aria-hidden />
          Conversaciones
        </Link>
      </nav>
      <div className="flex flex-col gap-1">
        <div className="px-2">
          <p className="truncate font-medium">{viewer.name}</p>
          <p className="text-muted-foreground truncate">{viewer.email}</p>
        </div>
        {failed && (
          <p role="alert" className="text-destructive px-2">
            No pudimos cerrar la sesión. Probá de nuevo.
          </p>
        )}
        <button type="button" className={item} onClick={() => void leave()}>
          <LogOutIcon aria-hidden />
          Cerrar sesión
        </button>
      </div>
    </aside>
  );
}
