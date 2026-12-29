import { encode } from "uqr";

import { Badge } from "#/components/ui/badge.tsx";
import { ConfirmDialog } from "#/components/ui/confirm-dialog.tsx";

// PROTOTYPE, throwaway (issue #7): where the number is linked, on `/whatsapp`. Three variants,
// switched by `?variant=`, over made-up states, switched by `?estado=`. No real call is made.

export const states = {
  "sin-computadora": "Sin computadora",
  riesgo: "Nunca vinculado",
  "sin-numero": "Riesgo ya aceptado",
  qr: "QR a la vista",
  historial: "Trayendo el historial",
  vinculado: "Vinculado",
  "sin-conexion": "Vinculado, sin conexión a WhatsApp",
  desvinculando: "Desvinculando",
  desvinculado: "Recién desvinculado",
  "qr-vencido": "El QR venció",
  passkey: "Pidió clave de acceso",
  fallo: "No se pudo vincular",
  "cerrado-en-el-telefono": "Desvinculado en el teléfono",
  restringido: "Número restringido",
  "computadora-apagada": "Computadora apagada",
  "otra-computadora": "Cambiar de computadora",
} as const;
export type State = keyof typeof states;
export const stateNames = Object.keys(states).filter((name): name is State => name in states);

export interface VariantProps {
  state: State;
  go: (state: State) => void;
  address: string;
}

export const phone = "11 0000-0000";
export const accepted = "Ana Prueba aceptó el riesgo de bloqueo el 29 de diciembre de 2026.";

type Tone = "info" | "warning" | "destructive" | "success";
/** What to say when there is no number, by how the last link ended. */
export const endings: Partial<Record<State, { tone: Tone; title: string; text: string }>> = {
  desvinculado: {
    tone: "success",
    title: `Se desvinculó el ${phone}`,
    text: "Las conversaciones que ya estaban siguen acá.",
  },
  "qr-vencido": {
    tone: "warning",
    title: "El QR venció",
    text: "Nadie lo escaneó a tiempo. Pedí otro con el teléfono en la mano.",
  },
  passkey: {
    tone: "destructive",
    title: "WhatsApp pidió una clave de acceso",
    text: "La computadora de la oficina no puede darla, y con otro QR va a pasar lo mismo. Avisale a quien instaló clockwerk.",
  },
  fallo: {
    tone: "destructive",
    title: "No se pudo vincular el número",
    text: "Fijate que el teléfono y la computadora tengan internet, y pedí otro QR.",
  },
  "cerrado-en-el-telefono": {
    tone: "warning",
    title: "El número se desvinculó desde el teléfono",
    text: "No llegan mensajes hasta que lo vincules otra vez.",
  },
};

export const riskTitle = "WhatsApp puede bloquear el número";
export const riskText =
  "La computadora de la oficina entra a tu WhatsApp con un programa que no es de WhatsApp. Por usarlo, WhatsApp puede bloquear el número, sin aviso y para siempre.";

export const stoppedTitle = "WhatsApp restringió el número";
export const stoppedText =
  "No lo vincules de nuevo: puede empeorar. Llamá a quien instaló clockwerk.";

export const scanSteps = [
  "Abrí WhatsApp en el teléfono del negocio.",
  "Entrá a Dispositivos vinculados: en Android está en el menú de los tres puntos; en iPhone, en Configuración.",
  "Tocá Vincular un dispositivo y apuntá la cámara a este código.",
];

export function Qr({ size = "size-56" }: { size?: string }) {
  const { data, size: side } = encode(`2@made-up-${"nobody-can-scan-this-".repeat(9)}`, {
    border: 2,
  });
  const path = data
    .flatMap((row, y) => row.map((dark, x) => (dark ? `M${x} ${y}h1v1h-1z` : "")))
    .join("");
  return (
    <div className="flex flex-col items-center gap-2">
      <svg
        role="img"
        aria-label="Código QR para vincular el número"
        viewBox={`0 0 ${side} ${side}`}
        shapeRendering="crispEdges"
        className={`${size} rounded-lg bg-white ring-1 ring-foreground/10`}
      >
        <path d={path} fill="black" />
      </svg>
      <Badge variant="info">nuevo</Badge>
    </div>
  );
}

export const UnlinkDialog = (props: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onConfirm: () => void;
}) => (
  <ConfirmDialog
    {...props}
    title={`¿Desvincular el ${phone}?`}
    description="clockwerk deja de recibir y enviar mensajes. Las conversaciones que ya están acá se quedan. Para volver hay que escanear otro QR."
    confirmLabel="Desvincular número"
  />
);
