// PROTOTYPE of issue #5: three ways a conversation shows its lead, switchable via `?variant=`.
import { ChevronDownIcon, HandshakeIcon, PlusIcon } from "lucide-react";
import { useState } from "react";

import { addLead, isQuiet, useLeads } from "#/components/prototype/lead-data.ts";
import type { Lead } from "#/components/prototype/lead-data.ts";
import {
  LeadBadge,
  LeadDetail,
  MoveLog,
  New,
  QuietBadge,
  StatusMenu,
  StatusSelect,
  UndoButton,
  daysLabel,
} from "#/components/prototype/lead-parts.tsx";
import { useVariant } from "#/components/prototype/switcher.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogHeader } from "#/components/ui/dialog.tsx";
import { RecordRow, RecordRows } from "#/components/ui/record-row.tsx";

/** The lead of any conversation here: the quoted one, until this one gets its own. */
function useChatLead(conversationId: string): Lead | undefined {
  const leads = useLeads();
  return leads.find(({ id }) => id === conversationId) ?? leads.find(({ id }) => id === "7");
}

/** Seen with no lead by `?variant=` and the button in the bar. */
const hasNone = () =>
  typeof window !== "undefined" && window.sessionStorage.getItem("prototype-no-lead") === "1";

const Create = ({ conversationId }: { conversationId: string }) => (
  <Button
    size="sm"
    variant="outline"
    className="self-start"
    onClick={() => {
      window.sessionStorage.removeItem("prototype-no-lead");
      addLead("Esta conversación", "Pastillas de freno", true, conversationId);
    }}
  >
    <PlusIcon aria-hidden /> Crear oportunidad
  </Button>
);

/** A: the status beside the contact's name, which moves it. */
export function LeadInHeader({ conversationId }: { conversationId: string }) {
  const lead = useChatLead(conversationId);
  if (useVariant() !== "A") {
    return null;
  }
  return !lead || hasNone() ? (
    <Create conversationId={conversationId} />
  ) : (
    <>
      <StatusMenu lead={lead}>
        <LeadBadge status={lead.status} /> <ChevronDownIcon aria-hidden />
      </StatusMenu>
      <New />
    </>
  );
}

/** B: a strip between the header and the messages: what they want, where it is, what to do. */
export function LeadStrip({ conversationId }: { conversationId: string }) {
  const lead = useChatLead(conversationId);
  if (useVariant() !== "B") {
    return null;
  }
  return (
    <div className="bg-muted/50 flex min-h-11 items-center gap-2 border-b px-3 py-1.5 text-sm">
      <HandshakeIcon aria-hidden className="text-muted-foreground size-4 shrink-0" />
      {!lead || hasNone() ? (
        <>
          <span className="text-muted-foreground flex-1">Sin oportunidad abierta</span>
          <Create conversationId={conversationId} />
        </>
      ) : (
        <>
          <span className="min-w-0 truncate font-medium">{lead.wanted}</span>
          <span className="text-muted-foreground min-w-0 truncate max-sm:hidden">
            {lead.quote && `${lead.quote} · `}
            {lead.moves[0]?.who}, {lead.moves[0]?.at.toLocaleLowerCase("es")}
          </span>
          {isQuiet(lead) && <QuietBadge days={lead.quietDays} />}
          <div className="ml-auto flex shrink-0 items-center gap-2">
            <StatusMenu lead={lead}>
              <LeadBadge status={lead.status} /> <ChevronDownIcon aria-hidden />
            </StatusMenu>
          </div>
        </>
      )}
    </div>
  );
}

/** In the contact's column: A and B as a row that opens the lead; C with everything in place. */
export function LeadInRecord({ conversationId }: { conversationId: string }) {
  const lead = useChatLead(conversationId);
  const variant = useVariant();
  const [isOpen, setOpen] = useState(false);
  if (variant === "B") {
    return null;
  }
  return (
    <section className="flex flex-col gap-2">
      <h3 className="text-muted-foreground flex items-center gap-2 text-xs font-medium">
        Oportunidad {variant === "C" && <New />}
      </h3>
      {!lead || hasNone() ? (
        <Create conversationId={conversationId} />
      ) : variant === "A" ? (
        <>
          <RecordRows>
            <RecordRow
              icon={HandshakeIcon}
              title={lead.wanted}
              description={
                lead.quietDays === 0 ? "Hoy" : `Sin movimiento hace ${daysLabel(lead.quietDays)}`
              }
              onOpen={() => setOpen(true)}
            />
          </RecordRows>
        </>
      ) : (
        <div className="flex flex-col gap-3 rounded-lg border p-3">
          <span className="text-sm font-medium">{lead.wanted}</span>
          <StatusSelect lead={lead} />
          <MoveLog lead={lead} limit={3} />
          <UndoButton lead={lead} />
        </div>
      )}
      <Dialog open={isOpen} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader title="Oportunidad" />
          {lead && <LeadDetail lead={lead} />}
        </DialogContent>
      </Dialog>
    </section>
  );
}

export function NoLeadToggle() {
  return (
    <Button
      size="sm"
      onClick={() => {
        if (hasNone()) {
          window.sessionStorage.removeItem("prototype-no-lead");
        } else {
          window.sessionStorage.setItem("prototype-no-lead", "1");
        }
        window.location.reload();
      }}
    >
      Con / sin oportunidad
    </Button>
  );
}
