import { useState } from "react";

import { ConnectionDot } from "#/components/grimstroke-state.tsx";
import { PairGrimstroke } from "#/components/pair-grimstroke.tsx";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Badge } from "#/components/ui/badge.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Facts } from "#/components/ui/facts.tsx";
import { RecordCard } from "#/components/ui/record-card.tsx";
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

/** Two cards, as a page of settings: the number and the computer, each with its state and action. */
export function VariantA({ state, go, address }: VariantProps) {
  const unlinking = useDialog();
  const [replacing, setReplacing] = useState(false);
  const isOff = state === "computadora-apagada";
  const ending = endings[state];
  const isLinked = ["vinculado", "historial", "sin-conexion", "otra-computadora"].includes(state);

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
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-4 p-4 pb-20">
      {ending && (
        <Alert variant={ending.tone}>
          <AlertTitle>{ending.title}</AlertTitle>
          <AlertDescription>{ending.text}</AlertDescription>
        </Alert>
      )}
      {state === "restringido" && (
        <Alert variant="destructive">
          <AlertTitle>{stoppedTitle}</AlertTitle>
          <AlertDescription>{stoppedText}</AlertDescription>
        </Alert>
      )}
      {state === "otra-computadora" && (
        <Alert variant="warning">
          <AlertTitle>Antes de cambiarla, desvinculá el número</AlertTitle>
          <AlertDescription>
            Así la de ahora entrega lo que le falta. Si no, esos mensajes se pierden.
          </AlertDescription>
          <AlertAction>
            <Button variant="link" onClick={unlinking.show}>
              Desvincular número
            </Button>
            <Button variant="link" onClick={() => setReplacing(true)}>
              Cambiarla igual
            </Button>
          </AlertAction>
        </Alert>
      )}
      <RecordCard
        title="Número"
        action={
          isLinked && (
            <Button variant="ghost" size="sm" onClick={unlinking.show}>
              Desvincular
            </Button>
          )
        }
      >
        {state === "qr" ? (
          <div className="flex flex-col items-center gap-6 sm:flex-row sm:items-start">
            <Qr />
            <ol className="flex flex-1 list-decimal flex-col gap-2 pl-4 text-sm">
              {scanSteps.map((step) => (
                <li key={step}>{step}</li>
              ))}
            </ol>
          </div>
        ) : isLinked || state === "desvinculando" || state === "restringido" ? (
          <Facts
            facts={[
              { label: "Número", value: phone },
              {
                label: "Estado",
                value:
                  state === "historial" ? (
                    "Trayendo los mensajes del teléfono: 40 %"
                  ) : state === "sin-conexion" ? (
                    <Badge variant="warning">Sin conexión a WhatsApp</Badge>
                  ) : state === "desvinculando" ? (
                    "Desvinculando: falta entregar los últimos mensajes"
                  ) : state === "restringido" ? (
                    <Badge variant="destructive">Restringido</Badge>
                  ) : (
                    <Badge variant="success">Vinculado</Badge>
                  ),
              },
              { label: "Riesgo de bloqueo", value: accepted, wide: true },
            ]}
          />
        ) : isOff ? (
          <p className="text-muted-foreground text-sm">
            Prendé la computadora para ver el número o cambiarlo.
          </p>
        ) : state === "riesgo" ? (
          <div className="flex flex-col items-start gap-3 text-sm">
            <p className="font-medium">{riskTitle}</p>
            <p className="text-muted-foreground">{riskText}</p>
            <Button onClick={() => go("qr")}>Aceptar el riesgo y pedir el QR</Button>
          </div>
        ) : (
          <div className="flex flex-col items-start gap-3 text-sm">
            <p className="text-muted-foreground">Sin número vinculado. {accepted}</p>
            <Button onClick={() => go("qr")}>{ending ? "Pedir otro QR" : "Pedir el QR"}</Button>
          </div>
        )}
      </RecordCard>
      <RecordCard
        title="Computadora de la oficina"
        action={
          <Button variant="ghost" size="sm" onClick={() => go("otra-computadora")}>
            Cambiar
          </Button>
        }
      >
        <p className="flex items-center gap-2 text-sm">
          <ConnectionDot connection={isOff ? "disconnected" : "connected"} />
          {isOff
            ? "Desconectada. Prendela y fijate que tenga internet."
            : "Conectada. Tiene que quedar prendida."}
        </p>
      </RecordCard>
      <UnlinkDialog {...unlinking.shown} onConfirm={() => go("desvinculando")} />
    </div>
  );
}
