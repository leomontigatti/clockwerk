import type { LinkProps } from "@tanstack/react-router";
import { EllipsisIcon, PencilIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { PageHeader } from "#/components/page-header.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";

// What a list of records and a record's own page are made of, laid out as mirana's.

export const ListPage = (props: { title: string; action: ReactNode; children: ReactNode }) => (
  <>
    <PageHeader title={props.title} actions={props.action} />
    <div className="flex flex-1 flex-col gap-4 p-4 has-data-[slot=empty]:pb-4 pb-20">
      {props.children}
    </div>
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
    <DropdownMenuContent align="end">{children}</DropdownMenuContent>
  </DropdownMenu>
);

/** Beside the name of a record that lacks something; one that lacks nothing says nothing. */
export const IncompleteBadge = ({ lacks }: { lacks: string[] }) =>
  lacks.length > 0 && <Badge variant="warning">Incompleto</Badge>;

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

export const EditButton = ({ onClick }: { onClick: () => void }) => (
  <Button variant="ghost" size="sm" onClick={onClick}>
    <PencilIcon aria-hidden /> Editar
  </Button>
);
