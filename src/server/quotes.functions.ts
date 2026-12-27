import { createServerFn } from "@tanstack/react-start";

import type {
  NewQuoteInput,
  QuoteAnswerInput,
  QuoteInput,
  QuoteListInput,
  SendQuoteInput,
} from "#/organization/quotes.ts";
import { withOrganization } from "#/server/with-organization.ts";

// The calls on quotes. The object reads each input itself: what a browser sends is checked there.

export const getQuotes = createServerFn({ method: "GET" })
  .validator((input: QuoteListInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.quotes(caller, data)),
  );

export const getQuote = createServerFn({ method: "GET" })
  .validator((input: { quoteId: string }) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.quote(caller, data.quoteId)),
  );

export const saveNewQuote = createServerFn({ method: "POST" })
  .validator((input: NewQuoteInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.createQuote(caller, data)),
  );

export const saveQuote = createServerFn({ method: "POST" })
  .validator((input: QuoteInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.updateQuote(caller, data)),
  );

export const removeQuote = createServerFn({ method: "POST" })
  .validator((input: { quoteId: string }) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.deleteQuote(caller, data.quoteId)),
  );

export const copyQuote = createServerFn({ method: "POST" })
  .validator((input: { quoteId: string }) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.duplicateQuote(caller, data.quoteId)),
  );

/** Sends the quote to the customer, as a WhatsApp message. */
export const sendQuoteMessage = createServerFn({ method: "POST" })
  .validator((input: SendQuoteInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.sendQuote(caller, data)),
  );

export const saveQuoteAnswer = createServerFn({ method: "POST" })
  .validator((input: QuoteAnswerInput) => input)
  .handler(({ data }) =>
    withOrganization((organization, caller) => organization.answerQuote(caller, data)),
  );
