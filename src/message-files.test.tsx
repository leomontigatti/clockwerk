// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { act, fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, expect, it, onTestFinished, vi } from "vite-plus/test";

import { MessageRun } from "#/components/inbox/message-run.tsx";
import type { ShownMessage } from "#/lib/inbox-queries.ts";

const file = (id: number, kind: ShownMessage["kind"], state: "awaited" | "stored") =>
  ({
    id,
    fromMe: false,
    at: 1000 * id,
    history: false,
    kind,
    text: null,
    truncated: false,
    fileName: kind === "document" ? "lista.pdf" : null,
    seconds: null,
    reason: null,
    media: { id: `f${id}`, mime: "x", size: 1, state, reason: null },
    edited: false,
    deleted: false,
    theirReaction: null,
    ourReaction: null,
    status: null,
    error: null,
    sender: null,
  }) satisfies ShownMessage;

const run = (state: "awaited" | "stored") => (
  <MessageRun
    messages={[file(1, "image", state), file(2, "voice", state), file(3, "document", state)]}
  />
);

beforeEach(() => {
  vi.useFakeTimers();
  onTestFinished(() => void vi.useRealTimers());
});

it("offers nothing to open or play until the file is here", () => {
  const { container, rerender } = render(run("awaited"));
  const sources = () =>
    [...container.querySelectorAll("img, audio")].map((element) => element.getAttribute("src"));

  const play = () => screen.getByRole<HTMLButtonElement>("button", { name: "Escuchar" });

  expect(play().disabled).toBe(true);
  expect(screen.queryByRole("button", { name: "Ampliar la foto" })).toBeNull();
  expect(screen.queryByRole("link")).toBeNull();
  expect(sources()).toEqual([]);

  rerender(run("stored"));
  expect(play().disabled).toBe(false);
  screen.getByRole("link", { name: "Abrir lista.pdf" });
  expect(sources()).toEqual(["/api/mensajes/1/archivo", "/api/mensajes/2/archivo"]);
});

it("says a file has not arrived only once it is late, and stops when it comes", () => {
  const { rerender } = render(run("awaited"));
  const late = () => screen.queryAllByText("Todavía no llegó").length;

  act(() => void vi.advanceTimersByTime(59_000));
  expect(late()).toBe(0);
  act(() => void vi.advanceTimersByTime(2000));
  expect(late()).toBe(3);

  rerender(run("stored"));
  expect(late()).toBe(0);
});

it.each(["load", "error"] as const)(
  "keeps the place of a photo that was on its way until its image ends in %s",
  (end) => {
    const { container, rerender } = render(run("awaited"));
    rerender(run("stored"));
    const holdsPlace = () => container.querySelector(".min-h-43") !== null;

    expect(holdsPlace()).toBe(true);
    fireEvent[end](screen.getByRole("img", { name: "Foto" }));
    expect(holdsPlace()).toBe(false);
  },
);
