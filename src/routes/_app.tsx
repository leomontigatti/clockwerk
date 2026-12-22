import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { AppSidebar } from "#/components/app-sidebar.tsx";
import { useSessionGuard } from "#/hooks/use-session-guard.ts";
import { getViewer } from "#/server/account.functions.ts";

// Every signed-in screen sits under this layout.
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const result = await getViewer();
    if (!result.ok) {
      // Signing in lands back on the page asked for.
      throw redirect({
        to: "/ingresar",
        search: { volver: location.href === "/" ? undefined : location.href },
      });
    }
    return { viewer: result.viewer };
  },
  // A signed-in page holds customers' data: the browser keeps no copy, so Back
  // after a sign-out cannot show it to the next person.
  headers: () => ({ "Cache-Control": "no-store" }),
  component: AppShell,
});

function AppShell() {
  const { viewer } = Route.useRouteContext();
  useSessionGuard(viewer.userId);

  return (
    <div className="flex min-h-svh max-md:flex-col">
      <AppSidebar viewer={viewer} />
      <main className="flex min-w-0 flex-1 flex-col">
        <Outlet />
      </main>
    </div>
  );
}
