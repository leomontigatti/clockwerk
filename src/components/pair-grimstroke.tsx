import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";

import { ConnectionDot } from "#/components/grimstroke-state.tsx";
import { Button } from "#/components/ui/button.tsx";
import { errorClass, log } from "#/lib/log.ts";
import { createPairingCode } from "#/server/grimstroke.functions.ts";

function Copyable({ value, label, large }: { value: string; label: string; large?: boolean }) {
  const [copied, setCopied] = useState(false);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
    } catch (error) {
      log.warn("clipboard", "the browser refused a copy", { error: errorClass(error) });
    }
  }

  return (
    <div className="bg-muted flex items-center gap-2 rounded-lg py-1 pr-1 pl-3">
      <span
        className={`min-w-0 flex-1 font-mono break-all ${large ? "py-1 text-2xl tracking-widest" : "text-xs"}`}
      >
        {value}
      </span>
      <Button variant="ghost" size="icon" aria-label={label} onClick={() => void copy()}>
        {copied ? <CheckIcon aria-hidden /> : <CopyIcon aria-hidden />}
      </Button>
    </div>
  );
}

const hour = new Intl.DateTimeFormat("es-AR", {
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});

/** The code, once the admin asks for one: each new one ends the one before. */
function PairingCode() {
  const [current, setCurrent] = useState<{ code: string; expiresAt: number } | null>(null);
  const [creating, setCreating] = useState(false);
  const [failed, setFailed] = useState(false);

  async function create() {
    setCreating(true);
    setFailed(false);
    const created = await createPairingCode().catch((error: unknown) => {
      log.error("pairing-code", "creating a code threw", { error: errorClass(error) });
      return null;
    });
    setCreating(false);
    if (created?.ok) {
      setCurrent(created);
    } else {
      setFailed(true);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5">
      {current && (
        <div className="flex w-full flex-col gap-1.5">
          <Copyable
            key={current.code}
            value={`${current.code.slice(0, 4)}-${current.code.slice(4)}`}
            label="Copiar código"
            large
          />
          <p className="text-muted-foreground text-xs">
            Sirve una sola vez, hasta las {hour.format(current.expiresAt)}.
          </p>
        </div>
      )}
      {/* A link button lines its words up with the text above it, not its padding. */}
      <div className={current ? "-ml-2.5" : undefined}>
        <Button
          variant={current ? "link" : "default"}
          disabled={creating}
          onClick={() => void create()}
        >
          {current ? "Crear otro código" : "Crear código"}
        </Button>
      </div>
      {failed && (
        <p role="alert" className="text-destructive">
          No pudimos crear el código. Probá de nuevo.
        </p>
      )}
    </div>
  );
}

function Step(props: { number: number; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span
        aria-hidden
        className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium"
      >
        {props.number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <p className="font-medium">{props.title}</p>
        {props.children}
      </div>
    </li>
  );
}

/** The steps that pair the office computer or, when `replacing`, another in its place. */
export function PairGrimstroke({
  address,
  replacing = false,
  onBack,
}: {
  address: string;
  replacing?: boolean;
  onBack?: () => void;
}) {
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-6 text-sm">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-medium">Conectá la computadora de la oficina</h2>
        <p className="text-muted-foreground">
          {replacing
            ? "Al conectar otra, la de ahora deja de funcionar, y se pierden los mensajes que todavía no entregó."
            : "Los mensajes de WhatsApp llegan por ella, así que tiene que quedar prendida."}
        </p>
      </div>
      <ol aria-label="Pasos para conectar la computadora" className="flex flex-col gap-6">
        <Step number={1} title="En esa computadora, abrí grimstroke" />
        <Step number={2} title="Escribí esta dirección">
          <Copyable value={address} label="Copiar dirección" />
        </Step>
        <Step number={3} title="Escribí el código">
          <PairingCode />
        </Step>
      </ol>
      <div className="flex items-center justify-between gap-2 border-t pt-4">
        <p className="text-muted-foreground flex items-center gap-2">
          <ConnectionDot connection="unpaired" />
          Esperando a la computadora…
        </p>
        {onBack && (
          <Button variant="ghost" onClick={onBack}>
            Volver
          </Button>
        )}
      </div>
    </div>
  );
}
