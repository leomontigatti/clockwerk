import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";

import { AppMenu, MemberMenu, OfficeComputerLink } from "#/components/app-sidebar.tsx";
import { HydrationMark } from "#/components/hydration-mark.tsx";
import { AppFrame } from "#/components/ui/sidebar.tsx";
import { GrimstrokeContext, useLiveGrimstroke } from "#/hooks/use-grimstroke.ts";
import { useLiveUpdates } from "#/hooks/use-live-updates.ts";
import { ReplyDraftsContext, useKeptReplyDrafts } from "#/hooks/use-reply-draft.ts";
import { useSessionGuard } from "#/hooks/use-session-guard.ts";
import { sidebarStartsFolded } from "#/lib/sidebar-state.ts";
import { getViewer } from "#/server/account.functions.ts";
import { getGrimstroke } from "#/server/grimstroke.functions.ts";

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
  loader: async () => {
    const grimstroke = await getGrimstroke();
    if (!grimstroke.ok) {
      throw new Error(`the office computer's state was refused: ${grimstroke.reason}`);
    }
    return { grimstroke, startsFolded: sidebarStartsFolded() };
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
  useLiveUpdates();
  const loaded = Route.useLoaderData();
  const grimstroke = useLiveGrimstroke(loaded.grimstroke);
  const replyDrafts = useKeptReplyDrafts();

  return (
    <GrimstrokeContext value={grimstroke}>
      <AppFrame
        startsFolded={loaded.startsFolded}
        header={<MemberMenu viewer={viewer} />}
        menu={<AppMenu />}
        footer={<OfficeComputerLink />}
      >
        <ReplyDraftsContext value={replyDrafts}>
          <Outlet />
        </ReplyDraftsContext>
      </AppFrame>
      <HydrationMark />
    </GrimstrokeContext>
  );
}
