import { Outlet, createFileRoute, redirect, retainSearchParams } from "@tanstack/react-router";
import * as z from "zod";

import { AppSidebar } from "#/components/app-sidebar.tsx";
import { PrototypeSwitcher } from "#/components/prototype/switcher.tsx";
import { SidebarInset, SidebarProvider } from "#/components/ui/sidebar.tsx";
import { GrimstrokeContext, useLiveGrimstroke } from "#/hooks/use-grimstroke.ts";
import { ReplyDraftsContext, useKeptReplyDrafts } from "#/hooks/use-reply-draft.ts";
import { useSessionGuard } from "#/hooks/use-session-guard.ts";
import { getViewer } from "#/server/account.functions.ts";
import { getGrimstroke } from "#/server/grimstroke.functions.ts";

// Every signed-in screen sits under this layout.
export const Route = createFileRoute("/_app")({
  // PROTOTYPE: which variant shows, kept by every link.
  validateSearch: z.object({ variant: z.enum(["A", "B", "C"]).optional().catch(undefined) }),
  search: { middlewares: [retainSearchParams(["variant"])] },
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
  loader: async () => {
    const grimstroke = await getGrimstroke();
    if (!grimstroke.ok) {
      throw new Error(`the office computer's state was refused: ${grimstroke.reason}`);
    }
    return { grimstroke };
  },
  // The page keeps the state current itself from here (`useLiveGrimstroke`).
  staleTime: Infinity,
  // A signed-in page holds customers' data: the browser keeps no copy, so Back
  // after a sign-out cannot show it to the next person.
  headers: () => ({ "Cache-Control": "no-store" }),
  component: AppShell,
});

function AppShell() {
  const { viewer } = Route.useRouteContext();
  useSessionGuard(viewer.userId);
  const grimstroke = useLiveGrimstroke(Route.useLoaderData().grimstroke);
  const replyDrafts = useKeptReplyDrafts();

  return (
    <GrimstrokeContext value={grimstroke}>
      {/* It stays open beside the page, so no key closes it. */}
      <SidebarProvider shortcut={false}>
        <AppSidebar viewer={viewer} />
        <SidebarInset className="min-w-0">
          <ReplyDraftsContext value={replyDrafts}>
            <Outlet />
          </ReplyDraftsContext>
        </SidebarInset>
        <PrototypeSwitcher />
      </SidebarProvider>
    </GrimstrokeContext>
  );
}
