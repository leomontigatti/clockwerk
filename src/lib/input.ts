import * as z from "zod";

// What the inputs of the organization's calls share, for the object and for the forms that write them.

/** A line of text that must be there. */
export const requiredText = z.string().trim().min(1).max(200);

/** A line of text that may be blank, and is then null. */
export const optionalText = z
  .string()
  .trim()
  .max(200)
  .nullable()
  .default(null)
  .transform((text) => (text === "" ? null : text));

/** Which records a list shows, and how many. */
export const listInput = z.object({
  search: z.string().max(200).default(""),
  limit: z.number().int().min(1).default(50),
});
