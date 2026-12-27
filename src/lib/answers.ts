/** Whether the object did what it was asked, and did not refuse with a `reason`. */
export const isAccepted = <Answer extends { ok: boolean }>(
  answer: Answer,
): answer is Extract<Answer, { ok: true }> => answer.ok;

/** What was read, or the error a screen's refusal is: these inputs are the app's own. */
export function accepted<Read extends { ok: boolean }>(read: Read, what: string) {
  if (!isAccepted(read)) {
    throw new Error(`${what} refused`);
  }
  return read;
}
