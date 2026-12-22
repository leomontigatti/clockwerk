import { useRouteContext } from "@tanstack/react-router";

import { MobileNavigation } from "#/components/app-sidebar.tsx";

/** The bar at the top of a signed-in screen: its title and, on a phone, the app's menu. */
export function PageHeader({ title }: { title: string }) {
  const { viewer } = useRouteContext({ from: "/_app" });
  return (
    <header className="flex h-12 shrink-0 items-center gap-2 border-b px-4">
      <MobileNavigation viewer={viewer} />
      <h1 className="text-sm font-medium">{title}</h1>
    </header>
  );
}
