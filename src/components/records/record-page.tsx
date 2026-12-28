import type { LinkProps } from "@tanstack/react-router";
import { EllipsisIcon, PencilIcon, TriangleAlertIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { PageHeader } from "#/components/page-header.tsx";
import { orMissing } from "#/components/records/parts.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "#/components/ui/card.tsx";
import {
  DataList,
  DataListItem,
  DataListItemLabel,
  DataListItemValue,
} from "#/components/ui/data-list.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "#/components/ui/item.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";

// What a list of records and a record's own page are made of, laid out as mirana's.

export const ListPage = (props: { title: string; action: ReactNode; children: ReactNode }) => (
  <>
    <PageHeader title={props.title} actions={props.action} />
    <div className="flex flex-col gap-4 p-4 pb-20">{props.children}</div>
  </>
);

/** An action of the page: on a phone, its icon alone, with a tooltip. */
export const HeaderButton = (props: {
  icon: LucideIcon;
  label: string;
  variant?: "default" | "outline";
  disabled?: boolean;
  onClick: () => void;
}) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <Button
          variant={props.variant}
          aria-label={props.label}
          disabled={props.disabled}
          onClick={props.onClick}
        />
      }
    >
      <props.icon aria-hidden /> <span className="max-sm:hidden">{props.label}</span>
    </TooltipTrigger>
    <TooltipContent className="sm:hidden">{props.label}</TooltipContent>
  </Tooltip>
);

/** What else can be done from a record's page. */
export const ActionsMenu = ({ children }: { children: ReactNode }) => (
  <DropdownMenu>
    <DropdownMenuTrigger render={<Button variant="outline" />}>
      <EllipsisIcon aria-hidden /> <span className="max-sm:sr-only">Acciones</span>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end" className="w-auto">
      {children}
    </DropdownMenuContent>
  </DropdownMenu>
);

export const CompletenessBadge = ({ lacks }: { lacks: string[] }) => (
  <Badge variant={lacks.length > 0 ? "warning" : "secondary"}>
    {lacks.length > 0 ? "Incompleto" : "Completo"}
  </Badge>
);

/** The lists' filter by whether something is missing. */
export const completeness = [
  { value: "incomplete", label: "Incompleto" },
  { value: "complete", label: "Completo" },
];

const listed = new Intl.ListFormat("es");

/** What an incomplete record still needs, above its page. */
export const IncompleteAlert = ({ what, lacks }: { what: string; lacks: string[] }) =>
  lacks.length > 0 && (
    <Alert variant="warning">
      <TriangleAlertIcon aria-hidden />
      <AlertTitle>{what} incompleto</AlertTitle>
      <AlertDescription>
        {lacks.length > 1 ? "Faltan" : "Falta"} {listed.format(lacks)}.
      </AlertDescription>
    </Alert>
  );

/** A record's page: its header, an `alert`, and its cards in a wide column and a narrow one. */
export const RecordPage = (props: {
  title: ReactNode;
  parent: { label: string; to: LinkProps["to"] };
  status?: ReactNode;
  alert?: ReactNode;
  actions?: ReactNode;
  /** The narrow column, at the end; on a phone, first unless `mainFirst`. */
  side: ReactNode;
  mainFirst?: boolean;
  children: ReactNode;
}) => (
  <>
    <PageHeader
      title={props.title}
      parent={props.parent}
      status={props.status}
      actions={props.actions}
    />
    <div className="flex flex-col gap-4 p-4 pb-20">
      {props.alert}
      <div className="flex flex-col gap-4 lg:grid lg:grid-cols-3 lg:items-start">
        <div className="flex min-w-0 flex-col gap-4 lg:col-span-2">{props.children}</div>
        <div className={`flex flex-col gap-4 lg:order-none ${props.mainFirst ? "" : "-order-1"}`}>
          {props.side}
        </div>
      </div>
    </div>
  </>
);

/** The page of a record that is not there. */
export const MissingRecord = (props: { title: string; children: ReactNode }) => (
  <>
    <PageHeader title={props.title} />
    <p className="p-4 text-sm">{props.children}</p>
  </>
);

export const RecordCard = (props: { title: string; action?: ReactNode; children: ReactNode }) => (
  <Card>
    <CardHeader>
      <CardTitle>{props.title}</CardTitle>
      {props.action && <CardAction>{props.action}</CardAction>}
    </CardHeader>
    <CardContent>{props.children}</CardContent>
  </Card>
);

export const EditButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="ghost" size="sm" onClick={onClick}>
    <PencilIcon aria-hidden /> Editar
  </Button>
);

interface Fact {
  icon: LucideIcon;
  /** What the icon stands for: its tooltip, and what a screen reader hears. */
  label: string;
  /** What is known; text that is null shows as `missing`. */
  value: ReactNode;
  missing?: string;
}

/** What is known of a record: each value after its icon, a missing one in muted text. */
export const Facts = ({ facts }: { facts: Fact[] }) => (
  <DataList className="gap-0">
    {facts.map(({ icon: Icon, label, value, missing = "" }) => (
      <DataListItem key={label} className="items-start! gap-3 py-1.5">
        <DataListItemLabel className="min-w-0">
          <Tooltip>
            <TooltipTrigger
              render={<span role="img" aria-label={label} className="flex h-5 items-center" />}
            >
              <Icon aria-hidden className="size-4" />
            </TooltipTrigger>
            <TooltipContent side="left">{label}</TooltipContent>
          </Tooltip>
        </DataListItemLabel>
        <DataListItemValue className="min-w-0 wrap-anywhere">
          {value ?? orMissing(null, missing)}
        </DataListItemValue>
      </DataListItem>
    ))}
  </DataList>
);

/** A record that belongs with this one: its name opens it, and `action` is what can be done here. */
export const LinkedItem = (props: {
  icon: LucideIcon;
  link: ReactNode;
  note?: string | null;
  action?: ReactNode;
}) => (
  <Item size="xs" variant="outline">
    <ItemMedia variant="icon">
      <props.icon aria-hidden />
    </ItemMedia>
    <ItemContent>
      <ItemTitle>{props.link}</ItemTitle>
      {props.note && <ItemDescription>{props.note}</ItemDescription>}
    </ItemContent>
    {props.action && <ItemActions>{props.action}</ItemActions>}
  </Item>
);
