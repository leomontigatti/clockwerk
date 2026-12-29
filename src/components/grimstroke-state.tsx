import type { Grimstroke } from "#/hooks/use-grimstroke.ts";

type Connection = Grimstroke["connection"];

export const connectionCopy: Record<
  Connection,
  { label: string; title: string; description: string }
> = {
  unpaired: {
    label: "Sin conectar",
    title: "Ninguna computadora conectada",
    description: "Los mensajes de WhatsApp llegan por la computadora de la oficina.",
  },
  disconnected: {
    label: "Apagada",
    title: "La computadora está desconectada",
    description:
      "Prendela y fijate que tenga internet. Mientras tanto, los mensajes llegan más tarde.",
  },
  connected: {
    label: "Conectada",
    title: "La computadora está conectada",
    description: "Tiene que quedar prendida para recibir y enviar mensajes.",
  },
  unknown: {
    label: "Sin datos",
    title: "No sabemos si la computadora está conectada",
    description: "Fijate que este dispositivo tenga internet. Seguimos probando solos.",
  },
};

export const connectionTones: Record<Connection, string> = {
  unpaired: "bg-muted-foreground",
  disconnected: "bg-warning",
  connected: "bg-success",
  unknown: "bg-muted-foreground",
};

/** The state as a colour, always beside its words. */
export function ConnectionDot({ connection }: { connection: Connection }) {
  return (
    <span aria-hidden className={`size-2 shrink-0 rounded-full ${connectionTones[connection]}`} />
  );
}
