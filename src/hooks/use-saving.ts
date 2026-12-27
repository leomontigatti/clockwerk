import { useMutation, useQueryClient } from "@tanstack/react-query";

import { isAccepted } from "#/lib/answers.ts";
import { liveKey } from "#/lib/live-updates.ts";
import { errorClass, log } from "#/lib/log.ts";

/**
 * A change to the organization's records, one at a time: `call` makes it, and once it is made the
 * screens read again, before `isPending` ends. A refusal is an error like any other. Those with the
 * same `inOrder` go one after the other, also from a screen that was left.
 */
export function useSaving<Input, Answer extends { ok: boolean }>(
  what: string,
  call: (input: Input) => Promise<Answer>,
  inOrder?: string,
) {
  const queryClient = useQueryClient();
  return useMutation({
    scope: inOrder === undefined ? undefined : { id: inOrder },
    mutationFn: async (input: Input) => {
      const answer = await call(input);
      if (!isAccepted(answer)) {
        throw new Error(`${what}: refused`);
      }
      return answer;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: liveKey }),
    onError: (error) => {
      log.warn("records", what, { error: errorClass(error) });
      // What was refused was written over something that is no longer so.
      void queryClient.invalidateQueries({ queryKey: liveKey });
    },
  });
}
