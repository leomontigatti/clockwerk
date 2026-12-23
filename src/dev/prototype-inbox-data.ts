// PROTOTYPE for issue 3: made-up conversations, in memory.
export type Visibility = "active" | "ignored" | "hidden";
export type Status = "waiting" | "sent" | "delivered" | "read" | "failed" | "unknown";

export interface Msg {
  id: string;
  fromMe: boolean;
  day: string;
  time: string;
  kind: "text" | "image" | "document" | "voice" | "unsupported";
  text?: string;
  fileName?: string;
  length?: string;
  status?: Status;
  edited?: boolean;
  deleted?: boolean;
  history?: boolean;
  reaction?: string;
  fromPhone?: boolean;
}

export interface Chat {
  id: string;
  name: string;
  phone: string;
  visibility: Visibility;
  unread: number;
  messages: Msg[];
}

let count = 0;
function msg(from: "in" | "out", day: string, time: string, rest: Partial<Msg>): Msg {
  count += 1;
  return { id: `m${count}`, fromMe: from === "out", day, time, kind: "text", ...rest };
}

const old = "12 de diciembre";

export const initialChats: Chat[] = [
  {
    id: "chat-1",
    name: "Marcos Ejemplo",
    phone: "+54 9 11 0000-0101",
    visibility: "active",
    unread: 2,
    messages: [
      msg("in", old, "10:12", {
        history: true,
        text: "Buenas, ¿tienen filtro de aceite para una Hilux 2014?",
      }),
      msg("out", old, "10:20", {
        history: true,
        status: "read",
        text: "Sí, tenemos. ¿Es la 2.5 o la 3.0?",
      }),
      msg("in", old, "10:21", { history: true, text: "3.0. Paso el lunes, gracias" }),
      msg("in", "Ayer", "17:40", {
        text: "Hola, necesito el kit de embrague para la misma camioneta",
      }),
      msg("out", "Ayer", "17:52", {
        status: "read",
        text: "Hola Marcos. Pasame el número de chasis así lo buscamos bien.",
      }),
      msg("in", "Ayer", "18:03", {
        kind: "image",
        text: "Es este, no sé si se lee",
        reaction: "👍",
      }),
      msg("in", "Ayer", "18:05", { kind: "voice", length: "0:23" }),
      msg("out", "Ayer", "18:20", {
        status: "read",
        fromPhone: true,
        edited: true,
        text: "Se lee bien. Mañana te confirmo precio.",
      }),
      msg("in", "Hoy", "09:14", { text: "Buen día, ¿pudiste averiguar el precio?" }),
      msg("in", "Hoy", "09:15", { text: "Si puede ser con el volante mejor" }),
    ],
  },
  {
    id: "chat-2",
    name: "Taller Prueba",
    phone: "+54 9 11 0000-0102",
    visibility: "active",
    unread: 0,
    messages: [
      msg("in", "Hoy", "08:40", {
        text: "Necesito 4 bujías y un juego de cables para un Gol Power 1.6",
      }),
      msg("out", "Hoy", "08:47", {
        kind: "document",
        fileName: "presupuesto-gol-power.pdf",
        status: "delivered",
        text: "Te paso el detalle",
      }),
      msg("in", "Hoy", "08:58", { deleted: true }),
      msg("in", "Hoy", "08:59", { text: "Dale, reservámelo" }),
      msg("out", "Hoy", "09:02", { status: "delivered", text: "Listo, te lo separo." }),
    ],
  },
  {
    id: "chat-3",
    name: "Lucía Muestra",
    phone: "+54 9 11 0000-0103",
    visibility: "active",
    unread: 1,
    messages: [
      msg("out", "Ayer", "12:10", {
        status: "failed",
        text: "El alternador reparado queda listo el jueves.",
      }),
      msg("in", "Hoy", "08:31", { kind: "unsupported", text: "Video" }),
    ],
  },
  {
    id: "chat-4",
    name: "Distribuidora Inventada",
    phone: "+54 9 11 0000-0104",
    visibility: "ignored",
    unread: 0,
    messages: [
      msg("in", "Ayer", "09:00", {
        kind: "document",
        fileName: "lista-de-precios-diciembre.pdf",
        text: "Lista actualizada",
      }),
      msg("out", "Ayer", "09:30", { status: "read", text: "Recibida, gracias." }),
    ],
  },
  {
    id: "chat-5",
    name: "+54 9 11 0000-0105",
    phone: "+54 9 11 0000-0105",
    visibility: "active",
    unread: 0,
    messages: [
      msg("in", "Ayer", "16:22", { text: "Hola, ¿hacen envíos al interior?" }),
      msg("out", "Ayer", "16:30", {
        status: "read",
        text: "Sí, por transporte. ¿Qué necesitás?",
      }),
    ],
  },
  {
    id: "chat-6",
    name: "Oscar Ficticio",
    phone: "+54 9 11 0000-0106",
    visibility: "active",
    unread: 0,
    messages: [
      msg("in", "Lunes", "11:05", { text: "¿Tenés pastillas de freno para Corsa Classic?" }),
      msg("out", "Lunes", "11:09", { status: "read", text: "Sí, delanteras y traseras." }),
      msg("in", "Lunes", "11:10", { text: "Genial, paso a la tarde" }),
    ],
  },
  {
    id: "chat-7",
    name: "Primo Ejemplo",
    phone: "+54 9 11 0000-0107",
    visibility: "hidden",
    unread: 3,
    messages: [msg("in", "Hoy", "07:55", { text: "¿A qué hora es el asado el sábado?" })],
  },
];

/** What the row of a list shows for a chat's last message. */
export function preview(message: Msg | undefined): string {
  if (!message) return "";
  if (message.deleted) return "Mensaje eliminado";
  const media = {
    text: "",
    image: "Foto",
    document: message.fileName ?? "Archivo",
    voice: `Mensaje de voz (${message.length ?? ""})`,
    unsupported: `${message.text ?? "Mensaje"}: miralo en el teléfono`,
  }[message.kind];
  return media || (message.text ?? "");
}
