import { useEffect, useEffectEvent, useRef, useState } from "react";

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

/** Makes the browser ask before it closes or reloads the page, until what it returns is called. */
function holdPage() {
  const hold = (event: BeforeUnloadEvent) => event.preventDefault();
  window.addEventListener("beforeunload", hold);
  return () => window.removeEventListener("beforeunload", hold);
}

/**
 * What is being written in a draft, which saves itself: soon after each change, one save at a time,
 * and on leaving the page. While nothing written waits to be saved, what others change shows; what
 * they changed while it waited is not saved over until staff say so.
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
  /** The last save made here: what was written meanwhile goes over it, not over what it replaced. */
  const last = useRef<{ over: string; revision: string } | null>(null);
  const saving = useSaving(
    "could not save a quote",
    async (input: QuoteInput) => {
      const over = input.revision;
      const revision = last.current?.over === over ? last.current.revision : over;
      const answer = await saveQuote({ data: { ...input, revision } });
      if (answer.ok) {
        last.current = { over, revision: answer.revision };
      }
      return answer;
    },
    { inOrder: `quote ${quote.id}` },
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
    if (!mine || mine.isSaved || content === null) {
      return;
    }
    // One whose conversation became another customer's keeps its customer, and not the conversation.
    const lostChat = quote.customerId !== null && destinations.length === 0;
    return saving
      .mutateAsync({
        quoteId: quote.id,
        revision: mine.revision,
        customerId: quote.customerId,
        conversationId: lostChat ? null : (quote.conversation?.id ?? null),
        vehicleId: written.vehicleId,
        ...content,
      })
      .then(
        ({ revision }) =>
          setMine(
            (now) =>
              now && (now.written === written ? { ...now, isSaved: true } : { ...now, revision }),
          ),
        () => setFailed(written),
      );
  }

  const saveNow = useEffectEvent(save);
  const canSave = isWaiting && content !== null && !saving.isPending && failed !== written;
  useEffect(() => {
    if (!canSave) {
      return;
    }
    const timer = setTimeout(() => void saveNow(), 500);
    return () => clearTimeout(timer);
  }, [canSave, written]);
  useEffect(
    () => () => {
      const saved = saveNow();
      if (saved) {
        void saved.finally(holdPage());
      }
    },
    [],
  );

  // Closing or reloading the page would lose it.
  useEffect(() => (isWaiting ? holdPage() : undefined), [isWaiting]);

  function edit(change: Partial<Written>) {
    const next = { ...written, ...change };
    setMine({
      written: next,
      isSaved: !saving.isPending && isKept(next),
      revision: isWaiting ? mine.revision : quote.revision,
    });
  }
  const isFailed = isWaiting && failed === written;
  // One line to write in, always.
  const lines = written.lines.length === 0 ? [blankLine] : written.lines;
  return {
    written: { ...written, lines },
    /** The fields that cannot be saved as they are: `validDays`, or a line's place and field. */
    wrong,
    content,
    /** Whether something written is not saved yet, and whether it could not be. */
    isWaiting,
    isFailed,
    /** Whether that is because another member changed the draft meanwhile. */
    isBehind: isFailed && mine.revision !== quote.revision,
    save,
    /** Saves it over what they changed. */
    keepMine: () => {
      setMine(mine && { ...mine, revision: quote.revision });
      setFailed(null);
    },
    takeTheirs: () => setMine(null),
    edit,
    editLine: (place: number, change: Partial<WrittenLine>) =>
      edit({ lines: lines.map((line, at) => (at === place ? { ...line, ...change } : line)) }),
    addLine: () => edit({ lines: [...lines, blankLine] }),
    removeLine: (place: number) => edit({ lines: lines.filter((_, at) => at !== place) }),
  };
}
