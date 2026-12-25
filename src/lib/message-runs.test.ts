import { describe, expect, it } from "vite-plus/test";

import { dayLabel } from "#/lib/dates.ts";
import { daysOf } from "#/lib/message-runs.ts";

const at = (iso: string) => Date.parse(`${iso}-03:00`);
const message = (
  time: string,
  rest: {
    id?: number;
    fromMe?: boolean;
    history?: boolean;
    sender?: string;
    status?: "read" | "sent";
    edited?: boolean;
  } = {},
) => ({
  id: 0,
  at: at(`2026-12-24T${time}`),
  fromMe: false,
  history: false,
  sender: null,
  status: null,
  edited: false,
  ...rest,
});
const shape = (messages: ReturnType<typeof message>[]) =>
  daysOf(messages).map(({ runs }) => runs.map((run) => run.length));

describe("a conversation's messages", () => {
  it("go together while one sender writes within 5 minutes of the last", () => {
    expect(shape([message("10:00"), message("10:04"), message("10:08"), message("10:13")])).toEqual(
      [[3, 1]],
    );
  });

  it("part at the other side, at another member and at another status", () => {
    const ours = { fromMe: true, sender: "Ana", status: "read" as const };
    expect(
      shape([
        message("10:00"),
        message("10:01", ours),
        message("10:01", { ...ours, sender: "Bruno" }),
        message("10:02", { ...ours, sender: "Bruno", status: "sent" }),
      ]),
    ).toEqual([[1, 1, 1, 1]]);
  });

  it("part at an edited one, whose mark would be taken for its neighbour's", () => {
    expect(shape([message("10:00"), message("10:01", { edited: true }), message("10:02")])).toEqual(
      [[1, 1, 1]],
    );
  });

  it("part where asked, so what was shown stays apart from what comes above it", () => {
    const messages = [message("10:00", { id: 1 }), message("10:01", { id: 2 })];
    expect(daysOf(messages, [2])[0]?.runs.map((run) => run.map(({ id }) => id))).toEqual([
      [1],
      [2],
    ]);
  });

  it("part at midnight in Argentina, and where the phone's past ends", () => {
    const midnight = at("2026-12-25T00:01:00");
    expect(
      shape([
        message("23:57", { history: true }),
        message("23:58"),
        { ...message("23:59"), at: midnight },
      ]),
    ).toEqual([[1], [1], [1]]);
  });
});

describe("a day's name", () => {
  it.each([
    ["2026-12-25T00:10:00", "Hoy"],
    ["2026-12-24T23:50:00", "Ayer"],
    ["2026-12-19T09:00:00", "Sábado"],
    ["2026-12-18T09:00:00", "18 de diciembre"],
    ["2025-12-25T09:00:00", "25 de diciembre de 2025"],
  ])("of %s, on a Friday, is %s", (day, name) => {
    expect(dayLabel(at(day), at("2026-12-25T08:00:00"))).toBe(name);
  });
});
