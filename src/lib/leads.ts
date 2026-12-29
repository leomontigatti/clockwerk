import * as z from "zod";

import { requiredText } from "#/lib/input.ts";

// The leads' vocabulary (GLOSSARY.md), shared by the organization's object and the screens.

/** In the order a sale goes through them. */
export const leadStatuses = [
  "new",
  "missingVin",
  "quoting",
  "quoted",
  "noResponse",
  "unavailable",
  "won",
  "lost",
] as const;

export type LeadStatus = (typeof leadStatuses)[number];

const closedStatuses = ["won", "lost"] as const satisfies readonly LeadStatus[];

export const openStatuses = leadStatuses.filter((status) => status !== "won" && status !== "lost");

/** Whether the enquiry is still going: a conversation has one such lead at most. */
export const isOpen = (status: LeadStatus) => !closedStatuses.some((closed) => closed === status);

/** Who moves a lead; `code` moves it for what happened, such as a quote sent. */
export const moverNames = ["member", "code", "assistant"] as const;

export type MoverName = (typeof moverNames)[number];

/** What a move was for. `hand` is one somebody chose. */
export const moveCauses = [
  "created",
  "hand",
  "quoteSent",
  "quoteAccepted",
  "silence",
  "reply",
  "undo",
] as const;

export type MoveCause = (typeof moveCauses)[number];

/** How many days a quote goes unanswered before its lead is `noResponse`, until staff set others. */
export const defaultSilenceDays = 2;

/** What staff write of a lead. */
export const leadFields = z.object({
  /** The parts asked for, in a few words. */
  wanted: requiredText,
});
