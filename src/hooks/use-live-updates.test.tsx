// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";

import { useLiveUpdates } from "#/hooks/use-live-updates.ts";
import { inboxKey } from "#/lib/inbox-queries.ts";

vi.mock("#/server/inbox.functions.ts", () => ({}));

/** A network that can go silent: nothing more arrives, and no socket is told of it. */
const network = { silent: false, sockets: 0 };

class FakeSocket extends EventTarget {
  static readonly OPEN = 1;
  static last: FakeSocket;
  readyState = 0;
  constructor() {
    super();
    FakeSocket.last = this;
    network.sockets += 1;
    this.#arrive(() => {
      this.readyState = FakeSocket.OPEN;
      this.dispatchEvent(new Event("open"));
    });
  }
  /** The object answers this and nothing else (`live-channel.workers.test.ts`). */
  send(data: string) {
    if (data === "ping") {
      this.#arrive(() => this.dispatchEvent(new MessageEvent("message", { data: "pong" })));
    }
  }
  /** On a dead connection the browser waits for the other side before it says "close". */
  close() {
    this.readyState = 2;
  }
  signal() {
    this.dispatchEvent(new MessageEvent("message", { data: "changed" }));
  }
  #arrive(what: () => void) {
    setTimeout(() => {
      if (!network.silent) {
        what();
      }
    }, 50);
  }
}

const read = vi.fn(() => Promise.resolve("read"));

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms));

/** The inbox on screen, its channel open and everything read. */
async function openInbox() {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const { unmount } = renderHook(
    () => {
      useLiveUpdates();
      useQuery({ queryKey: inboxKey, queryFn: read });
    },
    {
      wrapper: ({ children }) => (
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      ),
    },
  );
  await pass(1000);
  read.mockClear();
  return unmount;
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("WebSocket", FakeSocket);
  Object.assign(network, { silent: false, sockets: 0 });
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

it("replaces a connection that died silently within 42 seconds, and reads again", async () => {
  await openInbox();
  network.silent = true;
  await pass(40_000);
  network.silent = false;
  // Noticed by now: the first try to connect comes a second later.
  await pass(2000);

  expect(network.sockets).toBe(2);
  expect(read).toHaveBeenCalledTimes(1);
});

it("gives up on a new connection that never opens, and tries another", async () => {
  await openInbox();
  network.silent = true;
  await pass(45_000);
  expect(network.sockets).toBe(2);
  network.silent = false;
  await pass(15_000);

  expect(network.sockets).toBe(3);
  expect(read).toHaveBeenCalledTimes(1);
});

it("is not held back by a reading that the dead connection never answered", async () => {
  await openInbox();
  read.mockReturnValueOnce(new Promise(() => {}));
  FakeSocket.last.signal();
  network.silent = true;
  await pass(40_000);
  expect(read).toHaveBeenCalledTimes(1);
  network.silent = false;
  await pass(2000);

  expect(read.mock.calls.length).toBeGreaterThan(1);
});

it("starts over a first reading that the dead connection never answered, and hears later signals", async () => {
  read.mockReturnValueOnce(new Promise(() => {}));
  await openInbox();
  network.silent = true;
  await pass(40_000);
  network.silent = false;
  await pass(2000);
  expect(read).toHaveBeenCalled();

  read.mockClear();
  FakeSocket.last.signal();
  await pass(0);
  expect(read).toHaveBeenCalledTimes(1);
});

it("keeps a healthy connection, and reads only when it signals", async () => {
  await openInbox();
  await pass(10 * 60_000);
  expect(network.sockets).toBe(1);
  expect(read).not.toHaveBeenCalled();

  FakeSocket.last.signal();
  await pass(0);
  expect(read).toHaveBeenCalledTimes(1);
});

it("opens no other connection once the inbox is left", async () => {
  const leave = await openInbox();
  network.silent = true;
  await pass(35_000);
  leave();
  await pass(60_000);

  expect(network.sockets).toBe(1);
});
