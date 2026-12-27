import { createFileRoute, redirect } from "@tanstack/react-router";
import * as z from "zod";

import { HydrationMark } from "#/components/hydration-mark.tsx";
import { DevSignIn, PasswordSignIn } from "#/components/sign-in-forms.tsx";
import { useReloadOnSessionChange } from "#/hooks/use-session-guard.ts";
import { returnPath } from "#/lib/return-path.ts";
import { getViewer } from "#/server/account.functions.ts";
import { getSignIn } from "#/server/sign-in.functions.ts";

/**
 * `volver` is the page asked for before signing in, which signing in lands on:
 * a path of this app only (`returnPath`), so a link cannot send the member elsewhere.
 */
const searchSchema = z.object({
  volver: z.string().transform(returnPath).optional().catch(undefined),
});

export const Route = createFileRoute("/ingresar")({
  head: () => ({ meta: [{ title: "Ingresar · clockwerk" }] }),
  validateSearch: searchSchema,
  beforeLoad: async ({ search }) => {
    if ((await getViewer()).ok) {
      throw redirect({ href: search.volver ?? "/" });
    }
  },
  loader: () => getSignIn(),
  component: SignIn,
});

function SignIn() {
  const signIn = Route.useLoaderData();
  // Back to a form left mid sign-in would find its button still disabled.
  useReloadOnSessionChange();
  const returnTo = Route.useSearch().volver ?? "/";
  return (
    <main className="bg-sidebar flex min-h-svh items-center justify-center p-6">
      <div className="bg-card flex w-full max-w-sm flex-col gap-6 ring-foreground/10 rounded-xl p-6 ring-1">
        <h1 className="text-base font-medium">Ingresar a clockwerk</h1>
        {signIn.mode === "dev" ? (
          <DevSignIn members={signIn.members} returnTo={returnTo} />
        ) : (
          <PasswordSignIn returnTo={returnTo} />
        )}
      </div>
      <HydrationMark />
    </main>
  );
}
