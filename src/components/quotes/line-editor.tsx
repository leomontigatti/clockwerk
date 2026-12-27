import { PlusIcon, Trash2Icon } from "lucide-react";

import { IconButton } from "#/components/records/parts.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Input } from "#/components/ui/input.tsx";
import type { WrittenLine, useQuoteDraft } from "#/hooks/use-quote-draft.ts";
import { pesos, readPrice } from "#/lib/quotes.ts";
import type { QuoteLine } from "#/lib/quotes.ts";

const columns = "sm:grid-cols-[1fr_5.5rem_3rem_6.5rem_5.5rem_2rem]";

function subtotal({ quantity, unitPrice }: WrittenLine) {
  const sum = Number(quantity) * (readPrice(unitPrice) ?? Number.NaN);
  return Number.isNaN(sum) ? "" : pesos(sum);
}

/** A draft's lines, as a table to type in. */
export function LineEditor({ draft }: { draft: ReturnType<typeof useQuoteDraft> }) {
  return (
    <div className="flex flex-col gap-2">
      <div aria-hidden className={`text-muted-foreground hidden gap-2 text-xs sm:grid ${columns}`}>
        <span>Repuesto</span>
        <span>Código</span>
        <span>Cant.</span>
        <span>Precio c/u</span>
        <span className="text-end">Subtotal</span>
      </div>
      {draft.written.lines.map((line, place) => {
        const name = `Repuesto ${place + 1}`;
        const field = (key: keyof WrittenLine) => ({
          value: line[key],
          onValueChange: (value: string) => draft.editLine(place, { [key]: value }),
          "aria-invalid": draft.wrong.has(`${place}.${key}`),
        });
        return (
          <div
            // The lines have no id: their place is what names them.
            key={name}
            className={`grid grid-cols-[1fr_4rem_1fr_2rem] items-center gap-2 ${columns}`}
          >
            <Input
              aria-label={`${name}: descripción`}
              placeholder="Qué repuesto es"
              className="max-sm:col-span-full"
              {...field("description")}
            />
            <Input aria-label={`${name}: código`} placeholder="Código" {...field("partNumber")} />
            <Input aria-label={`${name}: cantidad`} inputMode="numeric" {...field("quantity")} />
            <Input
              aria-label={`${name}: precio de cada uno`}
              inputMode="decimal"
              placeholder="$"
              {...field("unitPrice")}
            />
            <span className="hidden text-end text-sm tabular-nums sm:block">{subtotal(line)}</span>
            <IconButton
              icon={Trash2Icon}
              destructive
              label={`Eliminar ${name.toLowerCase()}`}
              tooltip="Eliminar"
              onClick={() => draft.removeLine(place)}
            />
          </div>
        );
      })}
      <Button variant="ghost" size="sm" className="self-start" onClick={draft.addLine}>
        <PlusIcon aria-hidden /> Agregar repuesto
      </Button>
      <SavingNotice draft={draft} />
    </div>
  );
}

/** What became of what was written: the draft saves itself. */
function SavingNotice({ draft }: { draft: ReturnType<typeof useQuoteDraft> }) {
  if (draft.isBehind) {
    return (
      <div role="alert" className="text-destructive flex flex-wrap items-center gap-2 text-sm">
        Sin guardar: alguien más cambió este presupuesto mientras escribías.
        <Button variant="outline" size="sm" onClick={draft.takeTheirs}>
          Ver lo nuevo
        </Button>
        <Button variant="outline" size="sm" onClick={draft.keepMine}>
          Guardar lo mío
        </Button>
      </div>
    );
  }
  if (draft.isFailed) {
    return (
      <p role="alert" className="text-destructive flex items-center gap-2 text-sm">
        No pudimos guardar los cambios.
        <Button variant="outline" size="sm" onClick={draft.save}>
          Probar de nuevo
        </Button>
      </p>
    );
  }
  if (draft.wrong.size > 0) {
    return (
      <p role="alert" className="text-destructive text-sm">
        Sin guardar: revisá lo marcado en rojo.
      </p>
    );
  }
  return (
    <p role="status" className="text-muted-foreground text-xs">
      {draft.isWaiting ? "Guardando…" : "Los cambios se guardan solos."}
    </p>
  );
}

/** The lines of a quote that no longer changes. */
export const LineTable = ({ lines }: { lines: QuoteLine[] }) => (
  <ul className="flex flex-col divide-y text-sm">
    {lines.map(({ description, partNumber, quantity, unitPrice }, place) => (
      <li key={`${place}-${description}`} className="flex justify-between gap-4 py-2">
        <span>
          {quantity} × {description}
          {partNumber && <span className="text-muted-foreground"> · {partNumber}</span>}
        </span>
        <span className="tabular-nums">{pesos(quantity * (unitPrice ?? 0))}</span>
      </li>
    ))}
  </ul>
);
