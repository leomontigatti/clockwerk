// @vitest-environment jsdom
import "#/test-support/jsdom.ts";

import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, onTestFinished, vi } from "vite-plus/test";

import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "#/components/ui/message-scroller.tsx";

// jsdom lays nothing out: here every message is 100 px tall, in a view of 300.
const messageHeight = 100;
const viewHeight = 300;

const viewport = () => screen.getByRole("region", { name: "Mensajes" });
const messages = () => [...document.querySelectorAll("[data-message-id]")];

beforeEach(() => {
  const stubs = [
    vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function measure(
      this: HTMLElement,
    ) {
      const index = messages().indexOf(this);
      return index === -1
        ? new DOMRect(0, 0, 400, viewHeight)
        : new DOMRect(0, index * messageHeight - viewport().scrollTop, 400, messageHeight);
    }),
    vi.spyOn(Element.prototype, "clientHeight", "get").mockReturnValue(viewHeight),
    vi
      .spyOn(Element.prototype, "scrollHeight", "get")
      .mockImplementation(() => messages().length * messageHeight),
  ];
  onTestFinished(() => stubs.forEach((stub) => stub.mockRestore()));
  Element.prototype.scrollTo = function scrollTo(this: Element, to?: ScrollToOptions | number) {
    scrollToTop(this, typeof to === "object" ? (to.top ?? 0) : 0);
  };
});

function scrollToTop(element: Element, top: number) {
  element.scrollTop = top;
  fireEvent.scroll(element);
}

const transcript = (count: number) => (
  <MessageScrollerProvider autoScroll>
    <MessageScroller>
      <MessageScrollerViewport>
        <MessageScrollerContent>
          {Array.from({ length: count }, (_, index) => (
            <MessageScrollerItem key={index} messageId={String(index)}>
              mensaje {index}
            </MessageScrollerItem>
          ))}
        </MessageScrollerContent>
      </MessageScrollerViewport>
    </MessageScroller>
  </MessageScrollerProvider>
);

/** At its end, and no longer on its way there. */
const settled = () =>
  waitFor(() => {
    expect(viewport().scrollTop).toBe(700);
    expect(viewport().dataset["autoscrolling"]).toBeUndefined();
  });

const nextFrames = () =>
  new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  });

it("still follows new messages after a wheel turn that had nowhere further to go", async () => {
  const { rerender } = render(transcript(10));
  await settled();

  fireEvent.wheel(viewport(), { deltaY: 200 });
  rerender(transcript(11));

  await waitFor(() => expect(viewport().scrollTop).toBe(800));
});

it.each([
  ["down", { deltaY: 200 }],
  ["sideways", { deltaX: 200, deltaY: 0 }],
])(
  "still follows a burst of messages that a wheel turn %s at the end falls between",
  async (_, turn) => {
    const { rerender } = render(transcript(10));
    await settled();

    rerender(transcript(11));
    await waitFor(() => expect(viewport().scrollTop).toBe(800));
    await nextFrames();
    expect(viewport().dataset["autoscrolling"]).toBeDefined();
    fireEvent.wheel(viewport(), turn);
    rerender(transcript(12));

    await waitFor(() => expect(viewport().scrollTop).toBe(900));
  },
);

it("leaves whoever scrolled up where they are when a message arrives", async () => {
  const { rerender } = render(transcript(10));
  await settled();

  fireEvent.wheel(viewport(), { deltaY: -400 });
  scrollToTop(viewport(), 300);
  await nextFrames();
  rerender(transcript(11));
  await nextFrames();

  expect(viewport().scrollTop).toBe(300);
});
