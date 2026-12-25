import { dayOf } from "#/lib/dates.ts";
import type { MessageStatus } from "#/lib/conversations.ts";

/** What of a message decides which others it is shown together with. */
interface Placed {
  at: number;
  fromMe: boolean;
  history: boolean;
  sender: string | null;
  status: MessageStatus | null;
}

const runGapMs = 5 * 60_000;

/**
 * The messages by day, and each day's by runs: one sender's in a row, each less than 5
 * minutes after the last and in the same status, which share one line below them. A day
 * whose messages are part from the phone's past and part not is shown as two.
 */
export function daysOf<T extends Placed>(messages: readonly T[]) {
  const days: { day: string; at: number; history: boolean; runs: [T, ...T[]][] }[] = [];
  let last: T | undefined;
  for (const message of messages) {
    let day = days.at(-1);
    if (!day || day.day !== dayOf(message.at) || day.history !== message.history) {
      day = { day: dayOf(message.at), at: message.at, history: message.history, runs: [] };
      days.push(day);
      last = undefined;
    }
    const isSame =
      last?.fromMe === message.fromMe &&
      last.sender === message.sender &&
      last.status === message.status &&
      message.at - last.at < runGapMs;
    if (isSame) {
      day.runs.at(-1)?.push(message);
    } else {
      day.runs.push([message]);
    }
    last = message;
  }
  return days;
}
