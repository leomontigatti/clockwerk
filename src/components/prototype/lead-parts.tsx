// PROTOTYPE of issue #5: what every variant shows of a lead.
import { ArrowRightIcon, ClockAlertIcon, MessageSquareIcon, Undo2Icon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import {
  addLead,
  lastMove,
  leadLabels,
  leadTones,
  moveLead,
  undoMove,
} from "#/components/prototype/lead-data.ts";
import type { Lead } from "#/components/prototype/lead-data.ts";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";
import { Field } from "#/components/ui/field.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Select } from "#/components/ui/select.tsx";
import { toast } from "#/components/ui/toast.ts";
import { leadStatuses } from "#/lib/leads.ts";
import type { LeadStatus } from "#/lib/leads.ts";

export const New = () => (
  <Badge variant="outline" className="max-sm:hidden">
    nuevo patrón
  </Badge>
);

export const LeadBadge = ({ status }: { status: LeadStatus }) => (
  <Badge variant={leadTones[status]}>{leadLabels[status]}</Badge>
);

export const daysLabel = (days: number) => (days === 1 ? "1 día" : `${days} días`);

export const QuietBadge = ({ days }: { days: number }) => (
  <Badge variant="warning">
    <ClockAlertIcon aria-hidden /> {daysLabel(days)}
  </Badge>
);

/** Moves it and offers to take that back. */
export function moveAndTell(lead: Lead, to: LeadStatus) {
  if (lead.status === to) {
    return;
  }
  moveLead(lead.id, to);
  toast.success(`${lead.whom}: ${leadLabels[to]}`, {
    action: { label: "Deshacer", onAction: () => undoMove(lead.id) },
  });
}

export const StatusMenu = ({ lead, children }: { lead: Lead; children: ReactNode }) => (
  <DropdownMenu>
    <DropdownMenuTrigger
      render={<Button variant="outline" size="sm" aria-label="Mover la oportunidad" />}
    >
      {children}
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      {leadStatuses
        .filter((status) => status !== lead.status)
        .map((status) => (
          <DropdownMenuItem key={status} value={status} onClick={() => moveAndTell(lead, status)}>
            <ArrowRightIcon aria-hidden /> {leadLabels[status]}
          </DropdownMenuItem>
        ))}
    </DropdownMenuContent>
  </DropdownMenu>
);

export const StatusSelect = ({ lead }: { lead: Lead }) => (
  <Select
    aria-label="Estado de la oportunidad"
    value={lead.status}
    options={leadStatuses.map((value) => ({ value, label: leadLabels[value] }))}
    onValueChange={(next) => {
      const status = leadStatuses.find((one) => one === next);
      if (status) {
        moveAndTell(lead, status);
      }
    }}
  />
);

/** Every move, the last first, with who made it. */
export const MoveLog = ({ lead, limit }: { lead: Lead; limit?: number }) => (
  <ol className="flex flex-col gap-3">
    {lead.moves.slice(0, limit).map((move) => (
      <li key={move.id} className="flex flex-col gap-0.5 text-sm">
        <span className={move.isUndone ? "text-muted-foreground line-through" : "font-medium"}>
          {move.from === null ? "Creada" : `${leadLabels[move.from]} → ${leadLabels[move.to]}`}
        </span>
        <span className="text-muted-foreground text-xs">
          {move.who} · {move.at}
          {move.why && ` · ${move.why}`}
        </span>
      </li>
    ))}
  </ol>
);

export const UndoButton = ({ lead }: { lead: Lead }) => {
  const last = lastMove(lead);
  return (
    last && (
      <Button variant="outline" size="sm" className="self-start" onClick={() => undoMove(lead.id)}>
        <Undo2Icon aria-hidden /> Volver a {leadLabels[last.from]}
      </Button>
    )
  );
};

/** What opens when a card is pressed. */
export const LeadDetail = ({ lead }: { lead: Lead }) => (
  <div className="flex flex-col gap-5 text-sm">
    <dl className="grid grid-cols-2 gap-3">
      {[
        ["Busca", lead.wanted],
        ["Vehículo", lead.vehicle ?? "Sin vehículo"],
        ["Presupuesto", lead.quote ?? "Sin presupuesto"],
        ["Último mensaje", lead.quietDays === 0 ? "Hoy" : `Hace ${daysLabel(lead.quietDays)}`],
      ].map(([name, value]) => (
        <div key={name}>
          <dt className="text-xs font-medium">{name}</dt>
          <dd className="text-muted-foreground">{value}</dd>
        </div>
      ))}
    </dl>
    <StatusSelect lead={lead} />
    {lead.hasChat ? (
      <Button variant="outline" size="sm" className="self-start">
        <MessageSquareIcon aria-hidden /> Ir a la conversación
      </Button>
    ) : (
      <p className="text-muted-foreground">Sin conversación.</p>
    )}
    <section className="flex flex-col gap-3 border-t pt-4">
      <h3 className="text-xs font-medium">Movimientos</h3>
      <MoveLog lead={lead} />
      <UndoButton lead={lead} />
    </section>
  </div>
);

export function NewLeadDialog(props: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const [whom, setWhom] = useState("");
  const [wanted, setWanted] = useState("");
  return (
    <Dialog {...props}>
      <DialogContent>
        <DialogHeader title="Nueva oportunidad" />
        <Field label="Qué busca">
          <Input value={wanted} onValueChange={setWanted} placeholder="Pastillas de freno" />
        </Field>
        <Field label="Cliente o conversación">
          <Input value={whom} onValueChange={setWhom} placeholder="Opcional" />
        </Field>
        <DialogFooter>
          <Button variant="outline" onClick={() => props.onOpenChange(false)}>
            Cancelar
          </Button>
          <Button
            onClick={() => {
              addLead(whom || "Sin cliente", wanted || "Sin detalle", false);
              props.onOpenChange(false);
            }}
          >
            Crear oportunidad
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
