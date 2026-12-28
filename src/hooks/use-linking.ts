import { useSaving } from "#/hooks/use-saving.ts";
import { saveConversationCustomer } from "#/server/customers.functions.ts";

/** Makes a conversation a customer's or, with null, nobody's. */
export const useLinking = (failure?: string) =>
  useSaving(
    "could not link a conversation",
    (input: { conversationId: string; customerId: string | null }) =>
      saveConversationCustomer({ data: input }),
    { failure },
  );
