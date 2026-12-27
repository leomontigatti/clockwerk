/** Whether the object did what it was asked, and did not refuse with a `reason`. */
export const isAccepted = <Answer extends { ok: boolean }>(
  answer: Answer,
): answer is Extract<Answer, { ok: true }> => answer.ok;
