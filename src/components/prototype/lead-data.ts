// PROTOTYPE of issue #5: made-up leads in memory. Reloading the page starts over.
import { useSyncExternalStore } from "react";

import type { LeadStatus } from "#/lib/leads.ts";
import { leadStatuses } from "#/lib/leads.ts";

export const leadLabels: Record<LeadStatus, string> = {
  new: "Nuevo",
  missingVin: "Falta chasis",
  quoting: "Cotizando",
  quoted: "Cotizado",
  noResponse: "Sin respuesta",
  unavailable: "No disponible",
  won: "Ganado",
  lost: "Perdido",
};

export const leadTones = {
  new: "info",
  missingVin: "warning",
  quoting: "secondary",
  quoted: "info",
  noResponse: "warning",
  unavailable: "secondary",
  won: "success",
  lost: "secondary",
} as const;

export interface Move {
  id: number;
  from: LeadStatus | null;
  to: LeadStatus;
  who: string;
  why: string | null;
  at: string;
  isUndone?: boolean;
  isUndo?: boolean;
}

export interface Lead {
  id: string;
  whom: string;
  wanted: string;
  vehicle: string | null;
  quote: string | null;
  status: LeadStatus;
  /** Days with nobody writing. */
  quietDays: number;
  hasChat: boolean;
  moves: Move[];
}

const lead = (
  id: string,
  whom: string,
  wanted: string,
  status: LeadStatus,
  quietDays: number,
  more: Partial<Lead> = {},
): Lead => ({
  id,
  whom,
  wanted,
  status,
  quietDays,
  vehicle: null,
  quote: null,
  hasChat: true,
  moves: [
    ...(status === "new"
      ? []
      : [
          status === "noResponse"
            ? {
                id: 3,
                from: "quoted" as const,
                to: status,
                who: "clockwerk",
                why: "2 días sin respuesta",
                at: "Ayer 10:15",
              }
            : status === "quoted"
              ? {
                  id: 2,
                  from: "quoting" as const,
                  to: status,
                  who: "clockwerk",
                  why: "Bruno Prueba envió el presupuesto N° 12",
                  at: "Hoy 9:40",
                }
              : {
                  id: 2,
                  from: "new" as const,
                  to: status,
                  who: "Ana Prueba",
                  why: null,
                  at: "Hoy 9:12",
                },
        ]),
    { id: 1, from: null, to: "new", who: "Bruno Prueba", why: null, at: "Lunes 16:03" },
  ],
  ...more,
});

let leads: Lead[] = [
  lead("1", "Marta Ejemplo", "Bomba de agua", "new", 0, { vehicle: "Fiat Cronos 2021" }),
  lead("2", "+54 9 11 0000-0142", "Kit de distribución y correa poly V", "new", 3),
  lead("3", "Cliente del mostrador", "Óptica delantera derecha", "new", 0, { hasChat: false }),
  lead("4", "Taller Modelo", "Rótulas y extremos de dirección", "missingVin", 1, {
    vehicle: "Renault Kangoo",
  }),
  lead("5", "Julián de Prueba", "Amortiguadores traseros", "missingVin", 4, {
    vehicle: "VW Gol Trend 2014",
  }),
  lead("6", "Transportes Inventados del Litoral S.R.L.", "Embrague completo", "quoting", 0, {
    vehicle: "Iveco Daily 2018",
  }),
  lead("7", "Sofía Muestra", "Pastillas y discos de freno", "quoted", 0, {
    vehicle: "Ford Ka 2017",
    quote: "$ 80.000",
  }),
  lead("8", "Pedro Ficticio", "Radiador", "quoted", 1, {
    vehicle: "Peugeot 208 2016",
    quote: "$ 145.500",
  }),
  lead("9", "Lubricentro Demo", "Filtros de aire, aceite y combustible", "noResponse", 3, {
    vehicle: "Toyota Hilux 2020",
    quote: "$ 62.300",
  }),
  lead("10", "Raúl Supuesto", "Alternador", "noResponse", 6, {
    vehicle: "Chevrolet Corsa 2009",
    quote: "$ 210.000",
  }),
  lead("11", "Carla Ejemplar", "Espejo izquierdo eléctrico", "unavailable", 2, {
    vehicle: "Citroën C3 2012",
  }),
  lead("12", "Nico Prototipo", "Batería 12x65", "won", 0, { quote: "$ 98.000" }),
  lead("13", "Taller Modelo", "Bujías", "won", 1, { quote: "$ 31.200" }),
  lead("14", "Elena Inventada", "Caja de dirección", "lost", 5, { quote: "$ 390.000" }),
];

const listeners = new Set<() => void>();
const start = leads;

function change(next: Lead[]) {
  leads = next;
  for (const listener of listeners) {
    listener();
  }
}

export const useLeads = () =>
  useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => leads,
    () => start,
  );

/** Moves it and puts it first, where the last one moved goes. */
export function moveLead(id: string, to: LeadStatus) {
  const found = leads.find((one) => one.id === id);
  if (!found || found.status === to) {
    return;
  }
  const move = { from: found.status, to, who: "Ana Prueba", why: null, at: "Recién" };
  const moved = {
    ...found,
    status: to,
    moves: [{ ...move, id: found.moves.length + 10 }, ...found.moves],
  };
  change([moved, ...leads.filter((one) => one.id !== id)]);
}

export const lastMove = ({ moves }: Lead) => {
  const move = moves.find(({ isUndone, isUndo }) => !isUndone && !isUndo);
  return move && move.from !== null ? { ...move, from: move.from } : null;
};

export function undoMove(id: string) {
  change(
    leads.map((one) => {
      const last = one.id === id ? lastMove(one) : null;
      return last
        ? {
            ...one,
            status: last.from,
            moves: [
              {
                id: one.moves.length + 10,
                from: last.to,
                to: last.from,
                who: "Ana Prueba",
                why: "Deshizo el movimiento",
                at: "Recién",
                isUndo: true,
              },
              ...one.moves.map((move) =>
                move.id === last.id ? { ...move, isUndone: true } : move,
              ),
            ],
          }
        : one;
    }),
  );
}

export function addLead(whom: string, wanted: string, hasChat: boolean, id = `n${leads.length}`) {
  change([lead(id, whom, wanted, "new", 0, { hasChat }), ...leads]);
}

export const quietAfter = 2;

/** Open, and with nobody writing for as long as the setting says. */
export const isQuiet = ({ status, quietDays }: Lead) =>
  quietDays >= quietAfter && status !== "won" && status !== "lost";

export const byStatus = (all: readonly Lead[]) =>
  Object.fromEntries(
    leadStatuses.map((status) => [
      status,
      all.flatMap((one) => (one.status === status ? one.id : [])),
    ]),
  );
