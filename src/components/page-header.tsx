import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import type { ReactNode } from "react";

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from "#/components/ui/breadcrumb.tsx";
import { SidebarTrigger } from "#/components/ui/sidebar.tsx";

/**
 * The bar at the top of a signed-in screen: on a phone the app's menu, the list a record is in,
 * the title, the record's `status` beside it, and the `actions` on the whole page at its end.
 */
export function PageHeader(props: {
  title: ReactNode;
  parent?: { label: string; to: LinkProps["to"] };
  status?: ReactNode;
  actions?: ReactNode;
}) {
  const { title, parent } = props;
  return (
    <header className="flex h-14 shrink-0 items-center gap-2 border-b px-4">
      <SidebarTrigger className="md:hidden" />
      {parent ? (
        <Breadcrumb className="min-w-0">
          <BreadcrumbList className="flex-nowrap">
            <BreadcrumbItem className="max-sm:hidden">
              <BreadcrumbLink render={<Link to={parent.to} />}>{parent.label}</BreadcrumbLink>
            </BreadcrumbItem>
            <BreadcrumbSeparator className="max-sm:hidden" />
            <BreadcrumbItem className="min-w-0">
              <h1 className="min-w-0 truncate">
                <BreadcrumbPage className="font-medium">{title}</BreadcrumbPage>
              </h1>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      ) : (
        <h1 className="truncate text-sm font-medium">{title}</h1>
      )}
      {props.status}
      {props.actions && <div className="ms-auto flex shrink-0 gap-2">{props.actions}</div>}
    </header>
  );
}
