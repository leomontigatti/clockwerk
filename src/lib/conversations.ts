// The inbox's vocabulary (GLOSSARY.md), shared by the organization's object and the screens.

export const visibilityNames = ["active", "ignored", "hidden"] as const;

export const messageKinds = ["text", "image", "document", "voice", "unsupported"] as const;

/**
 * What became of a message the business wrote, from least to most: a later report never
 * lowers it, except that sending starts from `waiting`. `unknown` may have gone out.
 */
export const messageStatuses = [
  "waiting",
  "sending",
  "failed",
  "unknown",
  "sent",
  "delivered",
  "read",
  "played",
] as const;

export type MessageStatus = (typeof messageStatuses)[number];

/** The longest text WhatsApp is sent; grimstroke refuses more. */
export const longestText = 65_536;
