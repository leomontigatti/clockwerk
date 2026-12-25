import { dayOf } from "#/lib/dates.ts";
import type { MessageStatus } from "#/lib/conversations.ts";

/** What of a message decides which others it is shown together with. */
interface Placed {
  id: number;
  at: number;
  fromMe: boolean;
  history: boolean;
  sender: string | null;
  status: MessageStatus | null;
  edited: boolean;
}

const runGapMs = 5 * 60_000;

/**
 * The messages by day, and each day's by runs: one sender's in a row, each less than 5
 * minutes after the last, in the same status and edited or not alike, which share one line
 * below them. A day whose messages are part from the phone's past and part not is shown as two.
 * A message of `starts` begins a run, whoever sent the one before.
 */
export function daysOf<T extends Placed>(messages: readonly T[], starts: readonly number[] = []) {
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
      last.edited === message.edited &&
      message.at - last.at < runGapMs &&
      !starts.includes(message.id);
    if (isSame) {
      day.runs.at(-1)?.push(message);
    } else {
      day.runs.push([message]);
    }
    last = message;
  }
  return days;
}
