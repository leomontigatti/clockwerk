import { MessageCircleIcon } from "lucide-react";
import { useState } from "react";

import { ConnectionDot } from "#/components/grimstroke-state.tsx";
import { PairGrimstroke } from "#/components/pair-grimstroke.tsx";
import { Button } from "#/components/ui/button.tsx";
import { ConfirmDialog } from "#/components/ui/confirm-dialog.tsx";
import { Dialog, DialogContent, DialogFooter, DialogHeader } from "#/components/ui/dialog.tsx";
import { useDialog } from "#/hooks/use-dialog.ts";

import {
  Qr,
  UnlinkDialog,
  accepted,
  endings,
  phone,
  riskText,
  riskTitle,
  scanSteps,
  stoppedText,
  stoppedTitle,
} from "./shared.tsx";
import type { VariantProps } from "./shared.tsx";

const summary: Partial<Record<VariantProps["state"], { title: string; text: string }>> = {
  vinculado: {
    title: `${phone} vinculado`,
    text: "Los mensajes entran y salen por la computadora de la oficina.",
  },
  "otra-computadora": {
    title: `${phone} vinculado`,
    text: "Los mensajes entran y salen por la computadora de la oficina.",
  },
  historial: { title: `${phone} vinculado`, text: "Trayendo los mensajes del teléfono: 40 %" },
  "sin-conexion": {
    title: `${phone} sin conexión`,
    text: "La computadora no puede entrar a WhatsApp ahora.",
  },
  desvinculando: {
    title: `Desvinculando el ${phone}`,
    text: "Falta entregar los últimos mensajes.",
  },
  restringido: { title: stoppedTitle, text: stoppedText },
  "computadora-apagada": {
    title: "La computadora está desconectada",
    text: "Prendela y fijate que tenga internet. Mientras tanto, los mensajes llegan más tarde.",
  },
};

/** Today's quiet page, one state in the middle; linking happens in a dialog over it. */
export function VariantC({ state, go, address }: VariantProps) {
  const unlinking = useDialog();
  const [replacing, setReplacing] = useState(false);
  const [asking, setAsking] = useState(false);
  const ending = endings[state];
  const isLinked = ["vinculado", "historial", "sin-conexion", "otra-computadora"].includes(state);
  const { title, text } = summary[state] ??
    ending ?? { title: "Sin número vinculado", text: "Vinculalo para recibir los mensajes acá." };
  const canLink = !summary[state];
  const isOff = state === "computadora-apagada";

  if (state === "sin-computadora" || (state === "otra-computadora" && replacing)) {
    return (
      <PairGrimstroke
        address={address}
        replacing={state === "otra-computadora"}
        onBack={() => setReplacing(false)}
      />
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-xl flex-1 flex-col items-center gap-3 p-6 pt-16 text-center text-sm">
      <MessageCircleIcon aria-hidden className="size-8" />
      <h2 className="text-base font-medium">{title}</h2>
      <p className="text-muted-foreground max-w-sm">{text}</p>
      {canLink && (
        <Button onClick={() => (state === "riesgo" ? setAsking(true) : go("qr"))}>
          {ending ? "Vincular otra vez" : "Vincular número"}
        </Button>
      )}
      {isLinked && (
        <Button variant="outline" onClick={unlinking.show}>
          Desvincular número
        </Button>
      )}
      <div className="text-muted-foreground mt-8 flex flex-wrap items-center justify-center gap-x-2 border-t pt-4 text-xs">
        <ConnectionDot connection={isOff ? "disconnected" : "connected"} />
        Computadora {isOff ? "apagada" : "conectada"}
        <Button variant="link" size="xs" onClick={() => go("otra-computadora")}>
          Conectar otra
        </Button>
        {state !== "riesgo" && <p className="w-full">{accepted}</p>}
      </div>
      <ConfirmDialog
        open={asking}
        onOpenChange={setAsking}
        title={riskTitle}
        description={riskText}
        confirmLabel="Aceptar el riesgo"
        destructive={false}
        onConfirm={() => go("qr")}
      />
      <ConfirmDialog
        open={state === "otra-computadora"}
        onOpenChange={(open) => !open && !replacing && go("vinculado")}
        title="Antes de cambiarla, desvinculá el número"
        description="Así la de ahora entrega lo que le falta. Si no, esos mensajes se pierden."
        confirmLabel="Desvincular número"
        alternative={{ label: "Cambiarla igual", onSelect: () => setReplacing(true) }}
        onConfirm={() => go("desvinculando")}
      />
      <Dialog open={state === "qr"} onOpenChange={(open) => !open && go("sin-numero")}>
        <DialogContent>
          <DialogHeader title="Vincular número" />
          <ol className="flex list-decimal flex-col gap-1 pl-4 text-left text-sm">
            {scanSteps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <Qr size="size-64" />
          <DialogFooter>
            <Button variant="outline" onClick={() => go("sin-numero")}>
              Cerrar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <UnlinkDialog {...unlinking.shown} onConfirm={() => go("desvinculando")} />
    </div>
  );
}
