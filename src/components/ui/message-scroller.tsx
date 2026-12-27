"use client";

import { definePrimitive, elements, type Part } from "@ui-sdk/core";
import {
  type PartProps,
  type PrimitiveHandle,
  usePart,
  usePrimitive,
} from "@ui-sdk/react/primitive";
import { ArrowDownIcon } from "lucide-react";
import React from "react";
import { cn } from "#/lib/utils";
import { type Button, buttonVariants } from "#/components/ui/button.tsx";

/** shadcn/ui's shape: a class string and plain children, around UI SDK's part props. */
type WithClassName<T> = Omit<T, "className" | "children"> & {
  className?: string;
  children?: React.ReactNode;
};

export type MessageScrollerDefaultScrollPosition = "start" | "end" | "last-anchor";
export type MessageScrollerScrollAlign = "start" | "center" | "end" | "nearest";
export interface MessageScrollerScrollOptions {
  align?: MessageScrollerScrollAlign;
  behavior?: ScrollBehavior;
  scrollMargin?: number;
}
export interface MessageScrollerScrollable {
  end: boolean;
  start: boolean;
}
export interface MessageScrollerVisibilityState {
  currentAnchorId: string | null;
  visibleMessageIds: string[];
}

interface MessageScrollerOptions {
  /** Follows the end as content grows, while the reader is at the end. */
  autoScroll?: boolean;
  /** Where a transcript opens. */
  defaultScrollPosition?: MessageScrollerDefaultScrollPosition;
  /** How far from an edge, in pixels, still counts as at it. */
  scrollEdgeThreshold?: number;
  /** Space kept above an item scrolled to the top, in pixels. */
  scrollMargin?: number;
  /** How much of the previous item stays in view above a new turn, in pixels. */
  scrollPreviousItemPeek?: number;
}

interface MessageScrollerState {
  autoscrolling: boolean;
  end: boolean;
  pending: boolean;
  start: boolean;
}

type Mode = "following-bottom" | "free-scrolling" | "anchored-to-message" | "settling-jump";

const EDGE_THRESHOLD = 8;
const PREVIOUS_PEEK = 64;
/** Sub-pixel differences that rounding leaves, which never count as a move. */
const EPSILON = 0.5;
/** How long a scroll of ours keeps `data-autoscrolling`, in milliseconds. */
const AUTOSCROLL_MS = 180;
/** How long a jump's target is held while the items around it take their real sizes, in milliseconds. */
const SETTLE_MS = 1000;
/** Keys that scroll a focused scroller: pressing one is the reader taking over. */
const SCROLL_KEYS = new Set(["ArrowDown", "ArrowUp", "End", "Home", "PageDown", "PageUp", " "]);
const NO_VISIBILITY: MessageScrollerVisibilityState = {
  currentAnchorId: null,
  visibleMessageIds: [],
};
const SCROLLABLE: Record<`${boolean}-${boolean}`, MessageScrollerScrollable> = {
  "false-false": { end: false, start: false },
  "false-true": { end: true, start: false },
  "true-false": { end: false, start: true },
  "true-true": { end: true, start: true },
};

const px = (value: string) => {
  const number = Number.parseFloat(value);
  return Number.isFinite(number) ? number : 0;
};

const paddingOf = (el: HTMLElement) => {
  const style = getComputedStyle(el);
  return {
    end: px(style.paddingBlockEnd || style.paddingBottom),
    start: px(style.paddingBlockStart || style.paddingTop),
  };
};

const rowGapOf = (el: HTMLElement) => {
  const style = getComputedStyle(el);
  return px(style.rowGap === "normal" ? style.gap : style.rowGap);
};

/** An element's top, in the viewport's scroll coordinates. */
const offsetIn = (el: HTMLElement, viewport: HTMLElement) =>
  el.getBoundingClientRect().top - viewport.getBoundingClientRect().top + viewport.scrollTop;

/** An element's top, from the viewport's visible top. */
const topIn = (el: HTMLElement, viewport: HTMLElement) =>
  el.getBoundingClientRect().top - viewport.getBoundingClientRect().top;

const isAnchor = (el: HTMLElement) => el.dataset.scrollAnchor === "true";

/**
 * The scrolling a chat transcript needs: it opens at its end (or start, or
 * last turn), a new turn settles near the top with a peek of the one before
 * (a spacer below makes room while the reply is short), `autoScroll` follows
 * a streaming reply while the reader is at the end, scrolling up lets go,
 * and older messages added above keep the reader's place.
 */
const createScrollEngine = (context: {
  options: () => MessageScrollerOptions;
  parts: () => Iterable<Part>;
  store: {
    get: () => MessageScrollerState;
    set: (patch: Partial<MessageScrollerState>) => void;
  };
}) => {
  const { store } = context;
  const autoScroll = () => context.options().autoScroll ?? false;
  const threshold = () => context.options().scrollEdgeThreshold ?? EDGE_THRESHOLD;
  const peek = () => context.options().scrollPreviousItemPeek ?? PREVIOUS_PEEK;
  const margin = () => context.options().scrollMargin ?? 0;

  let viewport: HTMLElement | null = null;
  let content: HTMLElement | null = null;
  let spacer: HTMLElement | null = null;
  let preserveOnPrepend = () => true;
  // The content element the per-mount state below was started for.
  let started: HTMLElement | null = null;

  let mode: Mode = autoScroll() ? "following-bottom" : "free-scrolling";
  let streamingTurn: HTMLElement | null = null;
  let autoscrollTimer: ReturnType<typeof setTimeout> | null = null;
  let spacerHeight = 0;
  let spacerGap = 0;
  let itemCount = 0;
  let firstItem: HTMLElement | null = null;
  let lastScrollTop = 0;
  let defaultApplied = false;
  let pendingScroll: {
    messageId: string;
    options?: MessageScrollerScrollOptions;
  } | null = null;
  let prependRestore: { element: HTMLElement; viewportTop: number } | null = null;
  let seenAnchors = new WeakSet<HTMLElement>();
  let settling: {
    el: HTMLElement;
    options?: MessageScrollerScrollOptions;
    until: number;
  } | null = null;
  const frames = { commit: 0, flush: 0, visibility: 0 };

  const visibility = {
    ids: new Set<string>(),
    listeners: new Set<() => void>(),
    observer: null as IntersectionObserver | null,
    snapshot: NO_VISIBILITY,
  };

  const frame = (name: keyof typeof frames, run: () => void) => {
    if (frames[name]) {
      return;
    }
    frames[name] = requestAnimationFrame(() => {
      frames[name] = 0;
      run();
    });
  };

  const items = () =>
    content
      ? Array.from(content.children).filter(
          (el): el is HTMLElement => el instanceof HTMLElement && el !== spacer,
        )
      : [];

  const messageElement = (messageId: string) =>
    elements<{ messageId?: string }>(context, "item").find(
      (item) => item.props.messageId === messageId,
    )?.el;

  /** Where the last item ends, in scroll coordinates: the spacer doesn't count. */
  const contentEnd = () => {
    if (!(content && viewport)) {
      return 0;
    }
    const padding = paddingOf(content);
    const { top } = viewport.getBoundingClientRect();
    let end = padding.start + padding.end;
    for (const item of items()) {
      end = Math.max(
        end,
        item.getBoundingClientRect().bottom - top + viewport.scrollTop + padding.end,
      );
    }
    return end;
  };

  const scrollable = (): MessageScrollerScrollable => {
    if (!(viewport && content)) {
      return SCROLLABLE["false-false"];
    }
    const start = viewport.scrollTop > threshold();
    const end = contentEnd() - viewport.scrollTop - viewport.clientHeight > threshold();
    return SCROLLABLE[`${start}-${end}`];
  };

  const commit = () => {
    const edges = scrollable();
    const top = viewport?.scrollTop ?? 0;
    const scrolledUp = top < lastScrollTop - EPSILON;
    lastScrollTop = top;
    if (autoScroll() && !edges.end && mode !== "settling-jump" && mode !== "anchored-to-message") {
      mode = "following-bottom";
    } else if (
      mode === "following-bottom" &&
      edges.end &&
      scrolledUp &&
      !store.get().autoscrolling
    ) {
      mode = "free-scrolling";
    }
    // While following, the end is on its way: no "scroll to end" button.
    store.set({
      end: mode === "following-bottom" ? false : edges.end,
      start: edges.start,
    });
  };

  const computeVisibility = (): MessageScrollerVisibilityState => {
    if (!(content && viewport)) {
      return NO_VISIBILITY;
    }
    const view = viewport.getBoundingClientRect();
    // A turn is the current one once its top has risen past the margin and the peek.
    const line = view.top + margin() + peek();
    const measured = typeof IntersectionObserver === "undefined";
    const messages = items().filter((item) => item.dataset.messageId);
    const visibleMessageIds = messages
      .filter((item) => {
        if (!measured) {
          return visibility.ids.has(item.dataset.messageId as string);
        }
        const rect = item.getBoundingClientRect();
        return rect.bottom > line && rect.top < view.bottom;
      })
      .map((item) => item.dataset.messageId as string);
    const anchor = messages.findLast(
      (item) => isAnchor(item) && item.getBoundingClientRect().top <= line + EPSILON,
    );
    const currentAnchorId = anchor?.dataset.messageId ?? null;
    return visibleMessageIds.length === 0 && currentAnchorId === null
      ? NO_VISIBILITY
      : { currentAnchorId, visibleMessageIds };
  };

  const scheduleCommit = () => frame("commit", commit);

  const scheduleVisibility = () => {
    if (!visibility.listeners.size) {
      return;
    }
    frame("visibility", () => {
      if (!visibility.listeners.size) {
        return;
      }
      const next = computeVisibility();
      const previous = visibility.snapshot;
      if (
        next.currentAnchorId === previous.currentAnchorId &&
        next.visibleMessageIds.length === previous.visibleMessageIds.length &&
        next.visibleMessageIds.every((id, index) => id === previous.visibleMessageIds[index])
      ) {
        return;
      }
      visibility.snapshot = next;
      for (const listener of [...visibility.listeners]) {
        listener();
      }
    });
  };

  const setAutoscrolling = (on: boolean) => {
    if (autoscrollTimer !== null) {
      clearTimeout(autoscrollTimer);
      autoscrollTimer = null;
    }
    if (store.get().autoscrolling !== on) {
      store.set({ autoscrolling: on });
      commit();
    }
    if (on) {
      autoscrollTimer = setTimeout(() => {
        autoscrollTimer = null;
        store.set({ autoscrolling: false });
        commit();
      }, AUTOSCROLL_MS);
    }
  };

  /** Room below the last item, so an item near the end can still reach the top. */
  const setSpacer = (height: number) => {
    if (!spacer) {
      return;
    }
    const next = Math.max(0, Math.ceil(height));
    if (spacerHeight === next) {
      return;
    }
    spacerHeight = next;
    spacer.hidden = next === 0;
    spacer.style.height = `${next}px`;
    // The content's gap would add itself before the spacer.
    spacer.style.marginTop = next > 0 ? `${-spacerGap}px` : "";
  };

  const scrollTo = (
    top: number,
    {
      autoscroll = false,
      behavior = "auto",
    }: { autoscroll?: boolean; behavior?: ScrollBehavior } = {},
  ) => {
    if (!viewport) {
      return;
    }
    const target = Math.max(0, top);
    if (Math.abs(viewport.scrollTop - target) <= EPSILON) {
      viewport.scrollTop = target;
      commit();
      return;
    }
    if (autoscroll) {
      setAutoscrolling(true);
    }
    viewport.scrollTo({ behavior, top: target });
    scheduleCommit();
  };

  const scrollToStart = ({ behavior = "auto" }: MessageScrollerScrollOptions = {}) => {
    if (!viewport) {
      return false;
    }
    setSpacer(0);
    streamingTurn = null;
    mode = "free-scrolling";
    scrollTo(0, { behavior });
    scheduleVisibility();
    return true;
  };

  const scrollToEnd = ({ behavior = "auto" }: MessageScrollerScrollOptions = {}) => {
    if (!viewport) {
      return false;
    }
    setSpacer(0);
    streamingTurn = null;
    mode = autoScroll() ? "following-bottom" : "free-scrolling";
    scrollTo(Math.max(0, viewport.scrollHeight - viewport.clientHeight), {
      autoscroll: true,
      behavior,
    });
    scheduleVisibility();
    return true;
  };

  const targetTop = (el: HTMLElement, align: MessageScrollerScrollAlign, offset: number) => {
    if (!(viewport && content)) {
      return 0;
    }
    const top = offsetIn(el, viewport);
    const { height } = el.getBoundingClientRect();
    const padding = paddingOf(content);
    if (align === "center") {
      const room = Math.max(0, viewport.clientHeight - padding.start - padding.end);
      return top - padding.start - (room - height) / 2 - offset;
    }
    if (align === "end") {
      return top - viewport.clientHeight + height + padding.end + offset;
    }
    if (align === "nearest") {
      const bottom = top + height;
      const viewTop = viewport.scrollTop + padding.start;
      const viewBottom = viewport.scrollTop + viewport.clientHeight - padding.end;
      if (top >= viewTop && bottom <= viewBottom) {
        return viewport.scrollTop;
      }
      return top < viewTop
        ? top - padding.start - offset
        : bottom - viewport.clientHeight + padding.end + offset;
    }
    return top - padding.start - offset;
  };

  const scrollToElement = (
    el: HTMLElement,
    {
      align = "start",
      behavior = "auto",
      scrollMargin = margin(),
    }: MessageScrollerScrollOptions = {},
    { keepPreviousPeek = false } = {},
  ) => {
    if (!(content && viewport && content.contains(el))) {
      return false;
    }
    const top = targetTop(el, align, keepPreviousPeek ? scrollMargin + peek() : scrollMargin);
    setSpacer(top + viewport.clientHeight - contentEnd());
    prependRestore = { element: el, viewportTop: topIn(el, viewport) };
    mode = keepPreviousPeek ? "anchored-to-message" : "settling-jump";
    streamingTurn = keepPreviousPeek ? el : null;
    scrollTo(top, { behavior });
    scheduleVisibility();
    return true;
  };

  const anchorTurn = (el: HTMLElement) =>
    scrollToElement(el, { align: "start" }, { keepPreviousPeek: true });

  /** Keeps a turn at the top while its reply grows below it. */
  const reanchor = () =>
    !!streamingTurn?.isConnected && mode === "anchored-to-message" && anchorTurn(streamingTurn);

  /**
   * Jumps to a message and holds it there for a moment: the items it passed
   * were measured at their `content-visibility` placeholder size, and take
   * their real one once they draw.
   */
  const jumpTo = (el: HTMLElement, scrollOptions?: MessageScrollerScrollOptions) => {
    if (!scrollToElement(el, scrollOptions)) {
      return false;
    }
    settling = {
      el,
      options: scrollOptions,
      until: performance.now() + SETTLE_MS,
    };
    return true;
  };

  /** Puts a jump's target back where it was asked to go, until the reader scrolls. */
  const resettle = () => {
    const jump = settling;
    if (!(jump?.el.isConnected && mode === "settling-jump" && performance.now() < jump.until)) {
      settling = null;
      return false;
    }
    return scrollToElement(jump.el, jump.options);
  };

  const markDefaultApplied = () => {
    defaultApplied = true;
    store.set({ pending: false });
  };

  const scrollToMessage = (messageId: string, options?: MessageScrollerScrollOptions) => {
    const el = messageElement(messageId);
    if (el) {
      markDefaultApplied();
      pendingScroll = jumpTo(el, options) ? null : { messageId, options };
      return true;
    }
    if (itemCount === 0) {
      pendingScroll = { messageId, options };
      markDefaultApplied();
      return true;
    }
    return false;
  };

  const flushPendingScroll = () => {
    const pending = pendingScroll;
    const el = pending ? messageElement(pending.messageId) : undefined;
    if (!(pending && el && jumpTo(el, pending.options))) {
      return false;
    }
    pendingScroll = null;
    markDefaultApplied();
    return true;
  };

  const restorePrepend = () => {
    const restore = prependRestore;
    if (!(restore && viewport && restore.element.isConnected)) {
      return false;
    }
    const delta = topIn(restore.element, viewport) - restore.viewportTop;
    if (Math.abs(delta) <= EPSILON) {
      return false;
    }
    viewport.scrollTop += delta;
    restore.viewportTop = topIn(restore.element, viewport);
    scheduleCommit();
    scheduleVisibility();
    return true;
  };

  /** Remembers the first message in view, which older messages added above mustn't move. */
  const capturePrependAnchor = () => {
    if (!(content && viewport)) {
      prependRestore = null;
      return;
    }
    const view = viewport.getBoundingClientRect();
    const first = items().find((item) => {
      if (!item.dataset.messageId) {
        return false;
      }
      const rect = item.getBoundingClientRect();
      return rect.bottom > view.top && rect.top < view.bottom;
    });
    prependRestore = first ? { element: first, viewportTop: topIn(first, viewport) } : null;
  };

  const applyDefaultPosition = () => {
    const position = context.options().defaultScrollPosition ?? "end";
    if (defaultApplied || itemCount === 0 || !viewport) {
      return false;
    }
    let done: boolean;
    if (position === "last-anchor") {
      const anchor = items().findLast(isAnchor);
      done =
        !anchor || contentEnd() - offsetIn(anchor, viewport) <= viewport.clientHeight
          ? scrollToEnd()
          : anchorTurn(anchor);
    } else {
      done = position === "end" ? scrollToEnd() : scrollToStart();
    }
    if (done) {
      markDefaultApplied();
    }
    return done;
  };

  const followOrCommit = () => {
    if (mode === "following-bottom" && autoScroll()) {
      scrollToEnd();
      return;
    }
    commit();
    scheduleVisibility();
  };

  const settleFirstContent = (count: number) => {
    if (applyDefaultPosition() || (count > 0 && autoScroll() && scrollToEnd())) {
      return;
    }
    commit();
    scheduleVisibility();
  };

  /** New turns at the end: the first settles at the top, or a burst of them is followed. */
  const settleAppended = (appended: HTMLElement[]) => {
    const anchors = appended.filter(isAnchor);
    const [first] = anchors;
    if (!first) {
      return false;
    }
    if (autoScroll() && mode === "following-bottom" && anchors.length > 1) {
      scrollToEnd();
    } else {
      anchorTurn(first);
    }
    return true;
  };

  const settleContentChange = (
    list: HTMLElement[],
    previousCount: number,
    previousFirst: HTMLElement | null,
    newAnchors: HTMLElement[],
  ) => {
    if (flushPendingScroll()) {
      return;
    }
    if (previousCount === 0) {
      settleFirstContent(list.length);
      return;
    }
    if (preserveOnPrepend() && previousFirst && list.indexOf(previousFirst) > 0) {
      restorePrepend();
      return;
    }
    if (list.length > previousCount && settleAppended(list.slice(previousCount))) {
      return;
    }
    // An anchor that took another's place, like a sent message replacing its draft.
    const [replacing] = newAnchors;
    if (list.length === previousCount && replacing) {
      anchorTurn(replacing);
      return;
    }
    followOrCommit();
  };

  const handleContentChange = () => {
    if (!content) {
      return;
    }
    const list = items();
    const previousCount = itemCount;
    const previousFirst = firstItem;
    itemCount = list.length;
    firstItem = list[0] ?? null;
    const newAnchors = list.filter((item) => isAnchor(item) && !seenAnchors.has(item));
    for (const item of newAnchors) {
      seenAnchors.add(item);
    }
    settleContentChange(list, previousCount, previousFirst, newAnchors);
    capturePrependAnchor();
  };

  const handleResize = () => {
    if (mode === "following-bottom" && autoScroll()) {
      scrollToEnd();
      return;
    }
    if (resettle()) {
      return;
    }
    const before = spacerHeight;
    if (reanchor()) {
      // The reply now fills the view: follow it from here.
      if (autoScroll() && before > 0 && spacerHeight === 0) {
        scrollToEnd();
      }
      return;
    }
    scheduleCommit();
    scheduleVisibility();
  };

  const observeVisibility = () => {
    if (!viewport || visibility.observer) {
      return;
    }
    if (typeof IntersectionObserver === "undefined") {
      scheduleVisibility();
      return;
    }
    visibility.observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const id = (entry.target as HTMLElement).dataset.messageId;
          if (!id) {
            continue;
          }
          if (entry.isIntersecting) {
            visibility.ids.add(id);
          } else {
            visibility.ids.delete(id);
          }
        }
        scheduleVisibility();
      },
      {
        root: viewport,
        rootMargin: `${-(margin() + peek())}px 0px 0px 0px`,
        threshold: [0, 0.01, 0.5, 1],
      },
    );
    for (const item of elements(context, "item")) {
      visibility.observer.observe(item.el);
    }
    scheduleVisibility();
  };

  const unobserveVisibility = () => {
    cancelAnimationFrame(frames.visibility);
    frames.visibility = 0;
    visibility.observer?.disconnect();
    visibility.observer = null;
    visibility.ids.clear();
  };

  /** Starts a mounted transcript fresh, once its viewport and content are both in the page. */
  const start = () => {
    if (!(viewport && content) || started === content) {
      return;
    }
    started = content;
    mode = autoScroll() ? "following-bottom" : "free-scrolling";
    streamingTurn = null;
    itemCount = 0;
    firstItem = null;
    defaultApplied = false;
    prependRestore = null;
    seenAnchors = new WeakSet();
    lastScrollTop = viewport.scrollTop;
    handleContentChange();
    if (!defaultApplied && itemCount === 0) {
      store.set({ pending: false });
    }
  };

  const resizes = (el: HTMLElement, owns: () => boolean) => {
    if (typeof ResizeObserver === "undefined") {
      return () => undefined;
    }
    let id = 0;
    const observer = new ResizeObserver(() => {
      cancelAnimationFrame(id);
      id = requestAnimationFrame(() => {
        if (owns()) {
          handleResize();
        }
      });
    });
    observer.observe(el);
    return () => {
      cancelAnimationFrame(id);
      observer.disconnect();
    };
  };

  return {
    internal: {
      bindContent(el: HTMLElement) {
        content = el;
        spacerGap = rowGapOf(el);
        const children = new MutationObserver(() => {
          if (content === el && started === el) {
            handleContentChange();
          }
        });
        children.observe(el, { childList: true });
        const stopResizes = resizes(el, () => content === el);
        start();
        return () => {
          children.disconnect();
          stopResizes();
          if (content === el) {
            content = null;
            started = null;
          }
        };
      },
      bindItem(el: HTMLElement, messageId: string | undefined) {
        visibility.observer?.observe(el);
        scheduleVisibility();
        if (messageId && pendingScroll?.messageId === messageId) {
          frame("flush", () => {
            if (flushPendingScroll()) {
              capturePrependAnchor();
            }
          });
        }
        return () => {
          visibility.observer?.unobserve(el);
          if (messageId) {
            visibility.ids.delete(messageId);
          }
          scheduleVisibility();
        };
      },
      bindSpacer(el: HTMLElement) {
        spacer = el;
        spacerHeight = 0;
        return () => {
          if (spacer === el) {
            spacer = null;
          }
        };
      },
      bindViewport(el: HTMLElement, preserve: () => boolean) {
        viewport = el;
        preserveOnPrepend = preserve;
        const stopResizes = resizes(el, () => viewport === el);
        start();
        if (visibility.listeners.size) {
          observeVisibility();
        }
        return () => {
          stopResizes();
          if (viewport === el) {
            viewport = null;
            started = null;
            unobserveVisibility();
          }
        };
      },
      destroy() {
        for (const id of Object.values(frames)) {
          cancelAnimationFrame(id);
        }
        if (autoscrollTimer !== null) {
          clearTimeout(autoscrollTimer);
        }
        unobserveVisibility();
      },
      optionsChanged(previous: MessageScrollerOptions, next: MessageScrollerOptions) {
        if (previous.defaultScrollPosition !== next.defaultScrollPosition) {
          defaultApplied = false;
          queueMicrotask(applyDefaultPosition);
        }
        if (!!previous.autoScroll !== !!next.autoScroll) {
          queueMicrotask(() => {
            if (next.autoScroll && mode === "following-bottom" && itemCount) {
              scrollToEnd();
            } else {
              commit();
            }
          });
        }
      },
      scrolled() {
        commit();
        scheduleVisibility();
        capturePrependAnchor();
      },
      /** The reader took over: a wheel, a touch or a scrolling key. */
      userScrollIntent(isTowardsEnd = false) {
        // Still at the end: `commit` lets go once a scroll leaves it, and none comes when
        // there is nowhere further to go.
        const staysAtEnd = isTowardsEnd || !store.get().autoscrolling;
        if (mode === "following-bottom" && staysAtEnd && !scrollable().end) {
          return;
        }
        if (mode !== "free-scrolling") {
          streamingTurn = null;
          mode = "free-scrolling";
        }
      },
      visibility: {
        get: () => visibility.snapshot,
        subscribe(listener: () => void) {
          visibility.listeners.add(listener);
          if (visibility.listeners.size === 1) {
            observeVisibility();
          }
          return () => {
            visibility.listeners.delete(listener);
            if (!visibility.listeners.size) {
              unobserveVisibility();
              visibility.snapshot = NO_VISIBILITY;
            }
          };
        },
      },
    },
    scrollToEnd,
    scrollToMessage,
    scrollToStart,
  };
};

const scrollerAttrs = (state: MessageScrollerState) => ({
  "data-autoscrolling": state.autoscrolling ? "" : undefined,
  "data-pending-scroll": state.pending ? "" : undefined,
  "data-scrollable":
    [state.start && "start", state.end && "end"].filter(Boolean).join(" ") || undefined,
});

interface MessageScrollerButtonState {
  /** Whether there's more to scroll to that way. */
  active: boolean;
  direction: "start" | "end";
}

const messageScroller = definePrimitive({
  agent: { actions: ["scrollToEnd", "scrollToStart", "scrollToMessage"] },
  api: (context) => {
    const engine = createScrollEngine(context);
    let previous = context.options();
    context.onOptions((next) => {
      engine.internal.optionsChanged(previous, next);
      previous = next;
    });
    context.onDestroy(engine.internal.destroy);
    return engine;
  },
  name: "message-scroller",
  options: {
    autoScroll: "boolean",
    defaultScrollPosition: "string",
    scrollEdgeThreshold: "number",
    scrollMargin: "number",
    scrollPreviousItemPeek: "number",
  },
  slots: (slot) => ({
    button: slot<
      { behavior?: ScrollBehavior; direction?: "start" | "end"; id?: string },
      MessageScrollerButtonState
    >({
      attrs: (state, { props }) => {
        const direction = props.direction ?? "end";
        const active = direction === "start" ? state.start : state.end;
        return {
          "data-active": String(active),
          "data-direction": direction,
          // Out of the way, and out of the tab order, while there's nothing to scroll to.
          inert: active ? undefined : "",
          tabindex: active ? undefined : "-1",
        };
      },
      press: ({ api, el, props, store }) => {
        const direction = props.direction ?? "end";
        const state = store.get();
        if (!(direction === "start" ? state.start : state.end)) {
          return;
        }
        el?.blur();
        const behavior = props.behavior ?? "smooth";
        if (direction === "start") {
          api.scrollToStart({ behavior });
        } else {
          api.scrollToEnd({ behavior });
        }
      },
      props: { behavior: "string", direction: "string", id: "id" },
      state: (state, { props }) => {
        const direction = props.direction ?? "end";
        return {
          active: direction === "start" ? state.start : state.end,
          direction,
        };
      },
    }),
    content: slot({
      bind: (el, part) => part.api.internal.bindContent(el),
    }),
    item: slot<{ id?: string; messageId?: string; scrollAnchor?: boolean }>({
      attrs: (_state, { props }) => ({
        "data-message-id": props.messageId,
        "data-scroll-anchor": props.scrollAnchor ? "true" : "false",
      }),
      bind: (el, part) => part.api.internal.bindItem(el, part.props.messageId),
      props: { id: "id", messageId: "string", scrollAnchor: "boolean" },
    }),
    root: slot({ attrs: scrollerAttrs }),
    spacer: slot({
      attrs: () => ({ "aria-hidden": "true" }),
      bind: (el, part) => part.api.internal.bindSpacer(el),
    }),
    viewport: slot<{ preserveScrollOnPrepend?: boolean }>({
      attrs: scrollerAttrs,
      bind: (el, part) =>
        part.api.internal.bindViewport(el, () => part.props.preserveScrollOnPrepend !== false),
      on: {
        keydown: (event, { api }) => {
          if (SCROLL_KEYS.has(event.key)) {
            api.internal.userScrollIntent();
          }
        },
        scroll: (_event, { api }) => api.internal.scrolled(),
        touchmove: (_event, { api }) => api.internal.userScrollIntent(),
        wheel: (event, { api }) => api.internal.userScrollIntent(event.deltaY > 0),
      },
      props: { preserveScrollOnPrepend: "boolean" },
    }),
  }),
  state: (options: MessageScrollerOptions): MessageScrollerState => {
    const position = options.defaultScrollPosition ?? "end";
    return {
      autoscrolling: false,
      end: false,
      // Hidden until it opens where it should, so it never paints at the top first.
      pending: position === "end" || position === "last-anchor",
      start: false,
    };
  },
});

type MessageScrollerHandle = PrimitiveHandle<typeof messageScroller>;

const MessageScrollerContext = React.createContext<MessageScrollerHandle | null>(null);

const useScrollerHandle = (name: string) => {
  const handle = React.useContext(MessageScrollerContext);
  if (!handle) {
    throw new Error(`${name} must be used within a MessageScrollerProvider.`);
  }
  return handle;
};

export interface MessageScrollerProviderProps extends MessageScrollerOptions {
  children?: React.ReactNode;
}

/** Holds a transcript's scrolling, so controls outside the scroller can drive it. */
function MessageScrollerProvider(props: MessageScrollerProviderProps) {
  const {
    autoScroll = false,
    children,
    defaultScrollPosition = "end",
    scrollEdgeThreshold = EDGE_THRESHOLD,
    scrollMargin = 0,
    scrollPreviousItemPeek = PREVIOUS_PEEK,
  } = props;
  const handle = usePrimitive(messageScroller, {
    autoScroll,
    defaultScrollPosition,
    scrollEdgeThreshold,
    scrollMargin,
    scrollPreviousItemPeek,
  });

  return (
    <MessageScrollerContext.Provider value={handle}>{children}</MessageScrollerContext.Provider>
  );
}

function MessageScroller(props: WithClassName<PartProps<"div">>) {
  const { className, ...rest } = props;
  const handle = useScrollerHandle("MessageScroller");

  return usePart(
    handle,
    "root",
    {},
    {
      ...rest,
      className: cn(
        "cn-message-scroller group/message-scroller relative flex size-full min-h-0 flex-col overflow-hidden",
        className,
      ),
    },
    "div",
  );
}

function MessageScrollerViewport(
  props: WithClassName<PartProps<"div">> & {
    /**
     * Keeps the reader's place when older messages are added above.
     *
     * @default true
     */
    preserveScrollOnPrepend?: boolean;
  },
) {
  const {
    "aria-label": ariaLabel = "Mensajes",
    className,
    preserveScrollOnPrepend = true,
    role = "region",
    tabIndex = 0,
    ...rest
  } = props;

  return usePart(
    messageScroller,
    "viewport",
    { preserveScrollOnPrepend },
    {
      ...rest,
      "aria-label": ariaLabel,
      className: cn(
        "cn-message-scroller-viewport scroll-fade-b scrollbar-thin scrollbar-gutter-stable data-autoscrolling:scrollbar-thumb-transparent data-autoscrolling:scrollbar-track-transparent size-full min-h-0 min-w-0 overflow-y-auto overscroll-contain contain-content data-pending-scroll:invisible",
        className,
      ),
      role,
      tabIndex,
    },
    "div",
  );
}

/** Data attributes, which TypeScript only allows on JSX, not in a props object. */
type DataAttributes = Record<`data-${string}`, string | undefined>;

const MessageScrollerSpacer = (props: { className?: string }) => {
  const own: PartProps<"div"> & DataAttributes = {
    className: props.className,
    "data-message-scroller-spacer": "",
    hidden: true,
  };
  return usePart(messageScroller, "spacer", {}, own, "div");
};

function MessageScrollerContent(
  props: WithClassName<PartProps<"div">> & {
    /** Classes for the spacer that makes room below a short reply. */
    spacerClassName?: string;
  },
) {
  const {
    "aria-relevant": ariaRelevant = "additions",
    children,
    className,
    role = "log",
    spacerClassName,
    ...rest
  } = props;

  return usePart(
    messageScroller,
    "content",
    {},
    {
      ...rest,
      "aria-relevant": ariaRelevant,
      children: (
        <>
          {children}
          <MessageScrollerSpacer className={spacerClassName} />
        </>
      ),
      className: cn("gap-6 flex h-max min-h-full flex-col", className),
      role,
    },
    "div",
  );
}

function MessageScrollerItem(
  props: WithClassName<PartProps<"div">> & {
    /** Names the message, for `scrollToMessage` and the visibility hook. */
    messageId?: string;
    /**
     * Makes it a turn: added at the end, it settles near the top.
     *
     * @default false
     */
    scrollAnchor?: boolean;
  },
) {
  const { className, messageId, scrollAnchor = false, ...rest } = props;
  // Parts of a slot are told apart by key, and not every item has a messageId.
  const id = React.useId();

  return usePart(
    messageScroller,
    "item",
    { id, messageId, scrollAnchor },
    {
      ...rest,
      className: cn(
        "cn-message-scroller-item min-w-0 shrink-0 [contain-intrinsic-size:auto_10rem] [content-visibility:auto]",
        className,
      ),
    },
    "div",
  );
}

function MessageScrollerButton(
  props: WithClassName<PartProps<"button", MessageScrollerButtonState>> &
    Pick<React.ComponentProps<typeof Button>, "variant" | "size"> & {
      /**
       * How it scrolls.
       *
       * @default "smooth"
       */
      behavior?: ScrollBehavior;
      /**
       * Which end it scrolls to.
       *
       * @default "end"
       */
      direction?: "start" | "end";
    },
) {
  const {
    behavior,
    children,
    className,
    direction = "end",
    render,
    size = "icon-sm",
    type = "button",
    variant = "secondary",
    ...rest
  } = props;
  // Parts of a slot are told apart by key: two buttons must not share one.
  const id = React.useId();

  const own: PartProps<"button", MessageScrollerButtonState> & DataAttributes = {
    ...rest,
    children: children ?? (
      <>
        <ArrowDownIcon aria-hidden="true" className="size-4" />
        <span className="sr-only">{direction === "end" ? "Ir al final" : "Ir al principio"}</span>
      </>
    ),
    className: cn(
      render ? undefined : buttonVariants({ size, variant }),
      "border-border bg-background text-foreground transition-[translate,scale,opacity] duration-200 hover:bg-muted hover:text-foreground data-[active=false]:scale-95 data-[active=false]:duration-400 data-[active=false]:ease-[cubic-bezier(0.7,0,0.84,0)] data-[active=true]:translate-y-0 data-[active=true]:scale-100 data-[active=true]:ease-[cubic-bezier(0.23,1,0.32,1)] data-[direction=end]:data-[active=false]:translate-y-full data-[direction=start]:data-[active=false]:-translate-y-full motion-reduce:transition-none absolute inset-s-1/2 -translate-x-1/2 data-[active=false]:pointer-events-none data-[direction=start]:top-4 data-[direction=end]:bottom-4 data-[active=false]:opacity-0 data-[active=true]:opacity-100 rtl:translate-x-1/2 data-[direction=start]:[&_svg]:rotate-180",
      className,
    ),
    "data-size": size,
    "data-variant": variant,
    render,
    type,
  };
  return usePart(messageScroller, "button", { behavior, direction, id }, own, "button");
}

function useMessageScroller() {
  const { api } = useScrollerHandle("useMessageScroller");
  return React.useMemo(
    () => ({
      scrollToEnd: api.scrollToEnd,
      scrollToMessage: api.scrollToMessage,
      scrollToStart: api.scrollToStart,
    }),
    [api],
  );
}

/** Whether there's more to scroll to above (`start`) and below (`end`). */
function useMessageScrollerScrollable(): MessageScrollerScrollable {
  const { instance } = useScrollerHandle("useMessageScrollerScrollable");
  const read = () => {
    const state = instance.get();
    return SCROLLABLE[`${state.start}-${state.end}`];
  };
  return React.useSyncExternalStore(instance.subscribe, read, read);
}

/** The messages in view, and the turn the reader is in. */
function useMessageScrollerVisibility(): MessageScrollerVisibilityState {
  const { api } = useScrollerHandle("useMessageScrollerVisibility");
  const { get, subscribe } = api.internal.visibility;
  return React.useSyncExternalStore(subscribe, get, () => NO_VISIBILITY);
}

export {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
  useMessageScroller,
  useMessageScrollerScrollable,
  useMessageScrollerVisibility,
};
