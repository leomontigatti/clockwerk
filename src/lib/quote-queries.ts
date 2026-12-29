import { queryOptions } from "@tanstack/react-query";

import { accepted } from "#/lib/answers.ts";
import { liveKey } from "#/lib/live-updates.ts";
import { getQuote, getQuotes } from "#/server/quotes.functions.ts";

const quotesKey = [...liveKey, "quotes"];

/** The quotes, the newest first: all of them, or those of a customer, a conversation or a vehicle. */
export const quotesQuery = (
  of: { customerId?: string; conversationId?: string; vehicleId?: string } = {},
) =>
  queryOptions({
    queryKey: [...quotesKey, "all", of],
    queryFn: async ({ signal }) => {
      // More than a shop has: the table searches, filters, sorts and pages all of them.
      const read = await getQuotes({ data: { ...of, limit: 100_000 }, signal });
      // Their days are named as of then, so the server and the browser agree.
      return { quotes: accepted(read, "the quotes were").quotes, readAt: Date.now() };
    },
  });

/** A quote and, while a draft, where it can go or why it cannot yet; null when there is none. */
export const quoteQuery = (quoteId: string) =>
  queryOptions({
    queryKey: [...quotesKey, "one", quoteId],
    queryFn: async ({ signal }) => {
      const read = await getQuote({ data: { quoteId }, signal });
      return !read.ok && read.reason === "notFound"
        ? null
        : { ...accepted(read, "the quote was"), readAt: Date.now() };
    },
  });

export type QuoteSummary = Awaited<
  ReturnType<NonNullable<ReturnType<typeof quotesQuery>["queryFn"]>>
>["quotes"][number];
export type OpenQuote = NonNullable<
  Awaited<ReturnType<NonNullable<ReturnType<typeof quoteQuery>["queryFn"]>>>
>;
