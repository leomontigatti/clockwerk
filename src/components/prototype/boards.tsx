// PROTOTYPE of issue #5: three boards of leads on /oportunidades, switchable via `?variant=`.
import { ClockAlertIcon, MessageSquareOffIcon, PlusIcon, Undo2Icon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { BoardCard, BoardList, BoardRoot } from "#/components/prototype/board-parts.ts";
import {
  byStatus,
  isQuiet,
  leadLabels,
  undoMove,
  useLeads,
} from "#/components/prototype/lead-data.ts";
import type { Lead } from "#/components/prototype/lead-data.ts";
import {
  LeadBadge,
  LeadDetail,
  New,
  NewLeadDialog,
  QuietBadge,
  daysLabel,
  moveAndTell,
} from "#/components/prototype/lead-parts.tsx";
import { PrototypeSwitcher, useVariant } from "#/components/prototype/switcher.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Dialog, DialogContent, DialogHeader } from "#/components/ui/dialog.tsx";
import { HeaderButton } from "#/components/ui/record-page.tsx";
import { SearchInput } from "#/components/ui/search-input.tsx";
import { Sheet, SheetContent, SheetHeader } from "#/components/ui/sheet.tsx";
import { TopBar } from "#/components/ui/top-bar.tsx";
import { ViewButtons } from "#/components/ui/view-buttons.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";
import { leadStatuses, openStatuses } from "#/lib/leads.ts";
import type { LeadStatus } from "#/lib/leads.ts";

/** The board's keys and pointer, over whatever a variant draws; `draw` gets each status's leads. */
function Board(props: {
  leads: readonly Lead[];
  onOpen: (id: string) => void;
  className: string;
  draw: (leadsOf: (status: LeadStatus) => Lead[]) => ReactNode;
}) {
  const { leads } = props;
  const leadOf = (id: string) => leads.find((one) => one.id === id);
  return (
    <BoardRoot
      className={props.className}
      lists={byStatus(leads)}
      names={leadLabels}
      onOpen={props.onOpen}
      onListsChange={(_lists, { key, to }) => {
        const lead = leadOf(key);
        const status = leadStatuses.find((one) => one === to);
        if (lead && status) {
          moveAndTell(lead, status);
        }
      }}
    >
      {({ lists }) =>
        props.draw((status) => (lists[status] ?? []).flatMap((id) => leadOf(id) ?? []))
      }
    </BoardRoot>
  );
}

const cardClassName =
  "bg-card ring-foreground/10 focus-visible:ring-ring/50 aria-selected:ring-ring data-dragging:bg-muted flex cursor-pointer touch-pan-y flex-col gap-1 rounded-lg p-2.5 text-start text-sm shadow-xs ring-1 outline-none focus-visible:ring-3 data-dragging:opacity-50 data-dragging:shadow-none";

function useBoard() {
  const all = useLeads();
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [shownId, setShownId] = useState<string | null>(null);
  const creating = useDialog();
  const holds = search.trim().toLocaleLowerCase("es");
  return {
    all,
    leads: all.filter(({ whom, wanted }) =>
      `${whom} ${wanted}`.toLocaleLowerCase("es").includes(holds),
    ),
    search,
    setSearch,
    isOpen: openId !== null,
    /** Kept while what shows it closes. */
    open: all.find(({ id }) => id === (openId ?? shownId)),
    show: (id: string) => {
      setOpenId(id);
      setShownId(id);
    },
    close: () => setOpenId(null),
    creating,
  };
}

const CreateButton = ({ onClick }: { onClick: () => void }) => (
  <HeaderButton icon={PlusIcon} label="Crear oportunidad" onClick={onClick} />
);

/** A: a column for each status, wide cards, and the lead in a sheet beside the board. */
export function VariantA() {
  const board = useBoard();
  return (
    <>
      <TopBar
        title="Oportunidades"
        status={<New />}
        actions={<CreateButton onClick={board.creating.show} />}
      />
      <div className="flex min-h-0 min-w-0 flex-1 flex-col gap-3 p-4">
        <div className="max-w-72">
          <SearchInput
            label="Buscar oportunidad"
            placeholder="Buscar por cliente o repuesto"
            value={board.search}
            onChange={board.setSearch}
          />
        </div>
        <Board
          leads={board.leads}
          onOpen={board.show}
          className="-mx-4 flex min-h-0 flex-1 snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-16"
          draw={(leadsOf) =>
            leadStatuses.map((status) => (
              <section
                key={status}
                className="bg-muted/50 flex w-64 shrink-0 snap-start flex-col rounded-xl"
              >
                <h2 className="flex items-center gap-2 p-3 pb-2 text-sm font-medium">
                  {leadLabels[status]}
                  <span className="text-muted-foreground">{leadsOf(status).length}</span>
                </h2>
                <BoardList
                  value={status}
                  aria-label={leadLabels[status]}
                  className="flex min-h-24 flex-1 flex-col gap-2 overflow-y-auto p-2 pt-0.5"
                >
                  {leadsOf(status).map((lead) => (
                    <BoardCard key={lead.id} value={lead.id} className={cardClassName}>
                      <span className="flex items-center gap-2">
                        <span className="min-w-0 flex-1 truncate font-medium">{lead.whom}</span>
                        {isQuiet(lead) && <QuietBadge days={lead.quietDays} />}
                      </span>
                      <span>{lead.wanted}</span>
                      <span className="text-muted-foreground flex justify-between gap-2 text-xs">
                        <span className="truncate">{lead.vehicle ?? "Sin vehículo"}</span>
                        <span className="shrink-0">{lead.quote}</span>
                      </span>
                    </BoardCard>
                  ))}
                </BoardList>
              </section>
            ))
          }
        />
      </div>
      <Sheet open={board.isOpen} onOpenChange={board.close}>
        <SheetContent>
          <SheetHeader title={board.open?.whom} />
          <div className="overflow-y-auto p-4 pt-0">
            {board.open && <LeadDetail lead={board.open} />}
          </div>
        </SheetContent>
      </Sheet>
      <NewLeadDialog {...board.creating.shown} />
    </>
  );
}

/** B: the open ones only, all in view, one line and a half each; closing is a drop on the foot. */
export function VariantB() {
  const board = useBoard();
  const [view, setView] = useState<"all" | "quiet">("all");
  const [phoneStatus, setPhoneStatus] = useState<LeadStatus>("new");
  const quiet = board.leads.filter(isQuiet);
  const last = board.all.find(({ moves }) => moves[0]?.at === "Recién" && !moves[0].isUndo);
  return (
    <>
      <TopBar
        title="Oportunidades"
        status={<New />}
        actions={
          <>
            <HeaderButton
              icon={Undo2Icon}
              label="Deshacer"
              variant="outline"
              disabled={!last}
              onClick={() => last && undoMove(last.id)}
            />
            <CreateButton onClick={board.creating.show} />
          </>
        }
      />
      <div className="flex min-h-0 flex-1 flex-col gap-3 p-4 pb-20">
        <ViewButtons
          label="Qué oportunidades ver"
          value={view}
          onChange={setView}
          views={[
            { value: "all", label: "Todas" },
            { value: "quiet", label: "Quietas", count: quiet.length, isUrgent: true },
          ]}
        />
        <div className="lg:hidden">
          <ViewButtons
            label="Qué estado ver"
            value={phoneStatus}
            onChange={setPhoneStatus}
            views={openStatuses.map((value) => ({ value, label: leadLabels[value] }))}
          />
        </div>
        <Board
          leads={view === "quiet" ? quiet : board.leads}
          onOpen={board.show}
          className="flex min-h-0 flex-1 flex-col gap-3"
          draw={(leadsOf) => (
            <>
              <div className="grid min-h-0 flex-1 rounded-xl border lg:grid-cols-6 lg:divide-x">
                {openStatuses.map((status) => (
                  <section
                    key={status}
                    className={`min-w-0 flex-col ${status === phoneStatus ? "flex" : "hidden"} lg:flex`}
                  >
                    <h2 className="flex justify-between border-b px-2.5 py-2 text-xs font-medium">
                      {leadLabels[status]}
                      <span className="text-muted-foreground">{leadsOf(status).length}</span>
                    </h2>
                    <BoardList
                      value={status}
                      aria-label={leadLabels[status]}
                      className="flex min-h-24 flex-1 flex-col gap-1 overflow-y-auto p-1"
                    >
                      {leadsOf(status).map((lead) => (
                        <BoardCard
                          key={lead.id}
                          value={lead.id}
                          className={`hover:bg-muted focus-visible:ring-ring/50 data-dragging:bg-muted aria-selected:bg-muted flex cursor-pointer touch-pan-y flex-col rounded-md border-l-2 px-2 py-1.5 text-sm outline-none focus-visible:ring-3 ${isQuiet(lead) ? "border-warning" : "border-transparent"}`}
                        >
                          <span className="truncate font-medium">{lead.wanted}</span>
                          <span className="text-muted-foreground truncate text-xs">
                            {lead.whom}
                          </span>
                          {isQuiet(lead) && (
                            <span className="text-warning-foreground text-xs">
                              Quieta hace {daysLabel(lead.quietDays)}
                            </span>
                          )}
                        </BoardCard>
                      ))}
                    </BoardList>
                  </section>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-3">
                {(["won", "lost"] as const).map((status) => (
                  <section key={status} className="rounded-xl border border-dashed p-2">
                    <h2 className="flex items-center gap-2 px-1 pb-1 text-xs font-medium">
                      {leadLabels[status]}
                      <span className="text-muted-foreground font-normal">
                        {leadsOf(status).length} este mes · soltá acá para cerrar
                      </span>
                    </h2>
                    <BoardList
                      value={status}
                      aria-label={leadLabels[status]}
                      className="flex min-h-8 gap-1 overflow-x-auto"
                    >
                      {leadsOf(status).map((lead) => (
                        <BoardCard
                          key={lead.id}
                          value={lead.id}
                          className="bg-muted focus-visible:ring-ring/50 max-w-48 shrink-0 cursor-pointer truncate rounded-md px-2 py-1 text-xs outline-none focus-visible:ring-3"
                        >
                          {lead.wanted} · {lead.whom}
                        </BoardCard>
                      ))}
                    </BoardList>
                  </section>
                ))}
              </div>
            </>
          )}
        />
      </div>
      <Dialog open={board.isOpen} onOpenChange={board.close}>
        <DialogContent>
          <DialogHeader title={board.open?.whom} />
          {board.open && <LeadDetail lead={board.open} />}
        </DialogContent>
      </Dialog>
      <NewLeadDialog {...board.creating.shown} />
    </>
  );
}

const phases: { name: string; hint: string; statuses: LeadStatus[] }[] = [
  { name: "Nos toca", hint: "Falta algo nuestro", statuses: ["new", "missingVin", "quoting"] },
  { name: "Le toca al cliente", hint: "Ya tiene precio", statuses: ["quoted", "noResponse"] },
  { name: "Resueltas", hint: "Este mes", statuses: ["unavailable", "won", "lost"] },
];

/** C: three columns by whose turn it is, a section for each status, and the open lead in place. */
export function VariantC() {
  const board = useBoard();
  const shown = board.isOpen ? board.open : undefined;
  return (
    <>
      <TopBar
        title="Oportunidades"
        status={<New />}
        actions={<CreateButton onClick={board.creating.show} />}
      />
      <div className="flex min-h-0 flex-1">
        <Board
          leads={board.leads}
          onOpen={board.show}
          className={`grid flex-1 content-start gap-6 p-4 pb-20 lg:grid-cols-3 ${shown ? "max-lg:hidden" : ""}`}
          draw={(leadsOf) =>
            phases.map(({ name, hint, statuses }) => (
              <section key={name} className="flex min-w-0 flex-col gap-4">
                <h2 className="flex items-baseline gap-2 text-sm font-medium">
                  {name}
                  <span className="text-muted-foreground text-xs font-normal">{hint}</span>
                </h2>
                {statuses.map((status) => (
                  <div key={status} className="flex flex-col gap-1.5">
                    <h3 className="flex items-center gap-2">
                      <LeadBadge status={status} />
                      <span className="text-muted-foreground text-xs">
                        {leadsOf(status).length}
                      </span>
                    </h3>
                    <BoardList
                      value={status}
                      aria-label={leadLabels[status]}
                      className="flex min-h-10 flex-col gap-1.5 rounded-lg empty:border empty:border-dashed"
                    >
                      {leadsOf(status).map((lead) => (
                        <BoardCard
                          key={lead.id}
                          value={lead.id}
                          className={`${cardClassName} ${shown?.id === lead.id ? "bg-muted" : ""}`}
                        >
                          <span className="flex items-center gap-2">
                            {isQuiet(lead) && (
                              <ClockAlertIcon
                                aria-hidden
                                className="text-warning size-4 shrink-0"
                              />
                            )}
                            <span className="min-w-0 flex-1 truncate font-medium">
                              {lead.wanted}
                            </span>
                            <span className="shrink-0 text-xs">{lead.quote}</span>
                          </span>
                          <span className="text-muted-foreground flex items-center gap-1.5 text-xs">
                            {!lead.hasChat && (
                              <MessageSquareOffIcon aria-hidden className="size-3 shrink-0" />
                            )}
                            <span className="min-w-0 flex-1 truncate">{lead.whom}</span>
                            <span>
                              {lead.quietDays === 0 ? "Hoy" : `Hace ${daysLabel(lead.quietDays)}`}
                            </span>
                          </span>
                        </BoardCard>
                      ))}
                    </BoardList>
                  </div>
                ))}
              </section>
            ))
          }
        />
        {shown && (
          <aside
            aria-label="Oportunidad"
            className="flex w-full flex-col gap-4 border-l p-4 lg:w-80 lg:shrink-0"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="min-w-0 truncate text-sm font-medium">{shown.whom}</h2>
              <Button variant="ghost" size="sm" onClick={board.close}>
                Cerrar
              </Button>
            </div>
            <LeadDetail lead={shown} />
          </aside>
        )}
      </div>
      <NewLeadDialog {...board.creating.shown} />
    </>
  );
}

export function LeadBoards() {
  const variant = useVariant();
  return (
    <div className="flex h-svh min-h-0 flex-col md:h-[calc(100svh-1rem)]">
      <div className="contents">
        {variant === "A" && <VariantA />}
        {variant === "B" && <VariantB />}
        {variant === "C" && <VariantC />}
      </div>
      <PrototypeSwitcher
        names={{ A: "Una columna por estado", B: "Todo a la vista", C: "A quién le toca" }}
      />
    </div>
  );
}
