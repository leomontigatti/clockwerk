import { useState } from "react";
import type { ReactNode } from "react";
import { CheckIcon } from "lucide-react";

import { PairGrimstroke } from "#/components/pair-grimstroke.tsx";
import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Checkbox } from "#/components/ui/checkbox.tsx";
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

type Progress = "done" | "current" | "later";

const Step = (props: {
  number: number;
  title: string;
  progress: Progress;
  action?: ReactNode;
  children?: ReactNode;
}) => (
  <li className="flex gap-3">
    <span
      className={`flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium ${props.progress === "done" ? "bg-primary text-primary-foreground" : ""}`}
    >
      {props.progress === "done" ? (
        <CheckIcon aria-label="Listo" className="size-3.5" />
      ) : (
        props.number
      )}
    </span>
    <div className="flex min-w-0 flex-1 flex-col gap-3 pt-0.5">
      <div className="flex min-h-6 items-center justify-between gap-2">
        <p
          className={
            props.progress === "later" ? "text-muted-foreground font-medium" : "font-medium"
          }
        >
          {props.title}
        </p>
        {props.action}
      </div>
      {props.children}
    </div>
  </li>
);

/** One checklist, always there: computer, risk, number. What is done folds, what is next is open. */
export function VariantB({ state, go, address }: VariantProps) {
  const unlinking = useDialog();
  const [agrees, setAgrees] = useState(false);
  const [missing, setMissing] = useState(false);
  const [replacing, setReplacing] = useState(false);
  const ending = endings[state];
  const noComputer = state === "sin-computadora";
  const isLinked = ["vinculado", "historial", "sin-conexion", "otra-computadora"].includes(state);
  const riskProgress: Progress = noComputer ? "later" : state === "riesgo" ? "current" : "done";
  const numberProgress: Progress =
    noComputer || state === "riesgo" ? "later" : isLinked ? "done" : "current";

  if (noComputer || (state === "otra-computadora" && replacing)) {
    return (
      <PairGrimstroke
        address={address}
        replacing={!noComputer}
        onBack={() => setReplacing(false)}
      />
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-6 pb-20 text-sm">
      <ol className="flex flex-col gap-6">
        <Step
          number={1}
          title={
            state === "computadora-apagada"
              ? "Computadora de la oficina apagada"
              : "Computadora de la oficina conectada"
          }
          progress={state === "computadora-apagada" ? "current" : "done"}
          action={
            <Button variant="ghost" size="sm" onClick={() => go("otra-computadora")}>
              Cambiar
            </Button>
          }
        >
          {state === "computadora-apagada" && (
            <p className="text-muted-foreground">Prendela y fijate que tenga internet.</p>
          )}
          {state === "otra-computadora" && (
            <div className="flex flex-col items-start gap-3 rounded-lg border p-3">
              <p>
                Desvinculá primero el número, así la de ahora entrega lo que le falta. Si no, esos
                mensajes se pierden.
              </p>
              <div className="flex flex-wrap gap-2">
                <Button onClick={unlinking.show}>Desvincular número</Button>
                <Button variant="outline" onClick={() => setReplacing(true)}>
                  Cambiarla igual
                </Button>
              </div>
            </div>
          )}
        </Step>
        <Step
          number={2}
          title={riskProgress === "done" ? "Riesgo de bloqueo aceptado" : riskTitle}
          progress={riskProgress}
        >
          {riskProgress === "current" ? (
            <>
              <p className="text-muted-foreground">{riskText}</p>
              <Checkbox checked={agrees} onCheckedChange={setAgrees}>
                Entiendo que pueden bloquear el número
              </Checkbox>
              <div>
                {missing && !agrees && (
                  <p role="alert" className="text-destructive mb-2 text-xs">
                    Marcá la casilla para seguir.
                  </p>
                )}
                <Button onClick={() => (agrees ? go("sin-numero") : setMissing(true))}>
                  Aceptar el riesgo
                </Button>
              </div>
            </>
          ) : (
            <p className="text-muted-foreground">{accepted}</p>
          )}
        </Step>
        <Step
          number={3}
          title={isLinked ? `${phone} vinculado` : "Vincular el número"}
          progress={numberProgress}
          action={
            isLinked && (
              <Button variant="ghost" size="sm" onClick={unlinking.show}>
                Desvincular
              </Button>
            )
          }
        >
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
          {state === "historial" && (
            <p className="text-muted-foreground">Trayendo los mensajes del teléfono: 40 %</p>
          )}
          {state === "sin-conexion" && (
            <p className="text-muted-foreground">
              La computadora no puede entrar a WhatsApp ahora.
            </p>
          )}
          {state === "desvinculando" && (
            <p className="text-muted-foreground">
              Desvinculando: falta entregar los últimos mensajes.
            </p>
          )}
          {state === "qr" && (
            <>
              <ol className="flex list-disc flex-col gap-1 pl-4">
                {scanSteps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              <Qr size="size-64" />
            </>
          )}
          {(state === "sin-numero" || ending) && (
            <div>
              <Button onClick={() => go("qr")}>{ending ? "Pedir otro QR" : "Pedir el QR"}</Button>
            </div>
          )}
        </Step>
      </ol>
      <UnlinkDialog {...unlinking.shown} onConfirm={() => go("desvinculando")} />
    </div>
  );
}
