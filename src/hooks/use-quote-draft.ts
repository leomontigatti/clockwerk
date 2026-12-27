import { useEffect, useEffectEvent, useState } from "react";

import { useSaving } from "#/hooks/use-saving.ts";
import type { OpenQuote } from "#/lib/quote-queries.ts";
import { priceText, quoteContent, readPrice } from "#/lib/quotes.ts";
import type { QuoteInput } from "#/organization/quotes.ts";
import { saveQuote } from "#/server/quotes.functions.ts";

/** A line as its fields hold it. */
export interface WrittenLine {
  description: string;
  partNumber: string;
  quantity: string;
  unitPrice: string;
}

/** What staff change in a draft, as its page holds it. */
interface Written {
  vehicleId: string | null;
  validDays: string;
  lines: WrittenLine[];
}

const blankLine: WrittenLine = { description: "", partNumber: "", quantity: "1", unitPrice: "" };
const isBlank = ({ description, partNumber, unitPrice }: WrittenLine) =>
  `${description}${partNumber}${unitPrice}`.trim() === "";

/** Its vehicle, unless it became another customer's: a draft with that one cannot be saved. */
const vehicleOf = ({ quote, unready }: OpenQuote) =>
  unready === "anotherCustomersVehicle" ? null : (quote.vehicle?.id ?? null);

const writtenFrom = (open: OpenQuote): Written => ({
  vehicleId: vehicleOf(open),
  validDays: String(open.quote.validDays),
  lines: open.quote.lines.map((line) => ({
    description: line.description,
    partNumber: line.partNumber ?? "",
    quantity: String(line.quantity),
    unitPrice: priceText(line.unitPrice),
  })),
});

/** What is written as the object takes it, blank lines aside, or what is wrong with it. */
function read({ validDays, lines }: Written) {
  // A blank line is not sent, so a problem's place among those sent is not its place on the page.
  const places = lines.flatMap((line, place) => (isBlank(line) ? [] : [place]));
  const parsed = quoteContent.safeParse({
    validDays: Number(validDays),
    lines: lines
      .filter((line) => !isBlank(line))
      .map((line) => ({
        description: line.description,
        partNumber: line.partNumber,
        quantity: Number(line.quantity),
        unitPrice: readPrice(line.unitPrice),
      })),
  });
  const wrong = new Set(
    parsed.error?.issues.map(({ path: [field, index, key] }) =>
      typeof index === "number" ? `${places[index]}.${String(key)}` : String(field),
    ),
  );
  return { content: parsed.data ?? null, wrong };
}

/**
 * What is being written in a draft, which saves itself: soon after each change, one save at a time,
 * and on leaving the page. While nothing written waits to be saved, what others change shows.
 */
export function useQuoteDraft(open: OpenQuote) {
  const { quote, destinations } = open;
  /** What was written here, over which revision of the draft. */
  const [mine, setMine] = useState<{
    written: Written;
    isSaved: boolean;
    revision: string;
  } | null>(null);
  const [failed, setFailed] = useState<Written | null>(null);
  const saving = useSaving("could not save a quote", (input: QuoteInput) =>
    saveQuote({ data: input }),
  );

  const isKept = (written: Written) => {
    const { content } = read(written);
    const { validDays, lines } = quote;
    return (
      written.vehicleId === (quote.vehicle?.id ?? null) &&
      JSON.stringify(content) === JSON.stringify(quoteContent.parse({ validDays, lines }))
    );
  };
  // It shows until it is saved and a revision with something else is read. A blank line, which is
  // never saved, is nothing else.
  const isMine =
    mine && (!mine.isSaved || mine.revision === quote.revision || isKept(mine.written));
  const written = isMine ? mine.written : writtenFrom(open);
  const { content, wrong } = read(written);
  const isWaiting = mine?.isSaved === false;

  function save() {
    if (!isWaiting || content === null) {
      return;
    }
    // One whose conversation became another customer's keeps its customer, and not the conversation.
    const lostChat = quote.customerId !== null && destinations.length === 0;
    saving.mutate(
      {
        quoteId: quote.id,
        customerId: quote.customerId,
        conversationId: lostChat ? null : (quote.conversation?.id ?? null),
        vehicleId: written.vehicleId,
        ...content,
      },
      {
        onSuccess: () =>
          setMine((now) => (now?.written === written ? { ...now, isSaved: true } : now)),
        onError: () => setFailed(written),
      },
    );
  }

  const saveNow = useEffectEvent(save);
  const canSave = isWaiting && content !== null && !saving.isPending && failed !== written;
  useEffect(() => {
    if (!canSave) {
      return;
    }
    const timer = setTimeout(() => saveNow(), 500);
    return () => clearTimeout(timer);
  }, [canSave, written]);
  useEffect(() => () => saveNow(), []);

  function edit(change: Partial<Written>) {
    const next = { ...written, ...change };
    setMine({
      written: next,
      isSaved: !saving.isPending && isKept(next),
      revision: quote.revision,
    });
  }
  // One line to write in, always.
  const lines = written.lines.length === 0 ? [blankLine] : written.lines;
  return {
    written: { ...written, lines },
    /** The fields that cannot be saved as they are: `validDays`, or a line's place and field. */
    wrong,
    content,
    /** Whether something written is not saved yet, and whether it could not be. */
    isWaiting,
    isFailed: isWaiting && failed === written,
    save,
    edit,
    editLine: (place: number, change: Partial<WrittenLine>) =>
      edit({ lines: lines.map((line, at) => (at === place ? { ...line, ...change } : line)) }),
    addLine: () => edit({ lines: [...lines, blankLine] }),
    removeLine: (place: number) => edit({ lines: lines.filter((_, at) => at !== place) }),
  };
}
