import { SidebarTrigger } from "#/components/ui/sidebar.tsx";

/** The bar at the top of a signed-in screen: its title and, on a phone, the app's menu. */
export function PageHeader({ title }: { title: string }) {
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger className="md:hidden" />
      <h1 className="text-sm font-medium">{title}</h1>
    </header>
  );
}
