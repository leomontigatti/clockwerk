import type { QueryClient } from "@tanstack/react-query";
import { HeadContent, Scripts, createRootRouteWithContext } from "@tanstack/react-router";
import type { ReactNode } from "react";

import { Button } from "#/components/ui/button.tsx";
import { Toaster } from "#/components/ui/toaster.tsx";

import icon from "../../assets/icon.svg?url";
import appCss from "../styles.css?url";

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "clockwerk" },
    ],
    links: [
      { rel: "stylesheet", href: appCss },
      { rel: "icon", type: "image/svg+xml", href: icon },
    ],
  }),
  shellComponent: RootDocument,
  notFoundComponent: () => <Notice message="No encontramos esa página." />,
  errorComponent: () => <Notice message="No pudimos cargar la página. Probá de nuevo." />,
});

function Notice(props: { message: string }) {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-2 p-6 text-sm">
      <h1>{props.message}</h1>
      <Button variant="link" render={<a href="/" />}>
        Ir al inicio
      </Button>
    </main>
  );
}

function RootDocument({ children }: { children: ReactNode }) {
  return (
    <html lang="es-AR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Toaster />
        <Scripts />
      </body>
    </html>
  );
}
