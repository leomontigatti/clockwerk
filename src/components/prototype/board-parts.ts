// PROTOTYPE of issue #5: a board on UI SDK's `createTransfer`. A press opens a card and so does
// Enter; Space picks it up, the arrows carry it, Space drops it and Escape puts it back.
import {
  createChange,
  createRovingFocus,
  createTransfer,
  definePrimitive,
  spatialMove,
} from "@ui-sdk/core";
import type { TransferDraft, TransferLists } from "@ui-sdk/core";
import { createParts } from "@ui-sdk/react/primitive";

interface BoardOptions {
  lists?: TransferLists;
  onListsChange?: (lists: TransferLists, details: { key: string; to: string }) => void;
  onOpen?: (key: string) => void;
  names?: Record<string, string>;
}

interface BoardState {
  lists: TransferLists;
  focused: string | null;
  moving: TransferDraft | null;
}

const board = definePrimitive({
  name: "lead-board",
  options: { lists: "value", onListsChange: "callback", onOpen: "callback", names: "value" },
  controlled: ["lists"],
  state: (options: BoardOptions): BoardState => ({
    lists: options.lists ?? {},
    focused: null,
    moving: null,
  }),
  sync: (options) => (options.lists === undefined ? {} : { lists: options.lists }),
  api: (context) => {
    const change = createChange(context);
    return {
      isMoving: () => context.store.get().moving !== null,
      open: (key: string) => context.options().onOpen?.(key),
      roving: createRovingFocus<BoardState, { value: string }>(context, {
        slot: "card",
        key: "focused",
        move: spatialMove(),
      }),
      transfer: createTransfer<BoardState>(context, {
        key: "lists",
        draft: "moving",
        set: (value, details) => change("lists", value, details),
        listLabel: (list) => context.options().names?.[list],
        message: ({ type, label, list, position, total }) => {
          const place = `${list}, ${position} de ${total}`;
          return type === "grab"
            ? `Levantaste ${label}. ${place}.`
            : type === "move"
              ? `${label}: ${place}.`
              : type === "drop"
                ? `Soltaste ${label} en ${place}.`
                : `${label} volvió a ${place}.`;
        },
      }),
    };
  },
  slots: (slot) => ({
    root: slot<object, { lists: TransferLists }>({
      state: (state, { api }) => ({ lists: api.transfer.lists(state) }),
    }),
    list: slot<{ value: string }>({
      props: { value: "string" },
      attrs: () => ({ role: "listbox" }),
      bind: (el, { api, key }) => api.transfer.bindList(el, key),
    }),
    card: slot<{ value: string }>({
      props: { value: "string" },
      attrs: (state, part) => ({
        role: "option",
        "aria-selected": String(part.api.transfer.moving(state, part.key)),
        tabindex: part.api.roving.tabIndex(state, part),
        "data-dragging": part.api.transfer.dragging(state, part.key) ? "" : undefined,
        style: "user-select:none",
      }),
      on: {
        click: (_event, { api, key }) => api.open(key),
        keydown: (event, { el, api, key }) => {
          if (event.key === "Enter" && !api.isMoving()) {
            event.preventDefault();
            api.open(key);
          } else if (!api.transfer.keydown(event, key) && el) {
            api.roving.keydown(event, el);
          }
        },
        pointerdown: (event, { api, key }) => api.transfer.pointerdown(event, key),
      },
      bind: (el, part) => {
        const cleanups = [part.api.roving.bind(el, part), part.api.transfer.bindItem(el, part.key)];
        return () => {
          for (const cleanup of cleanups) {
            cleanup();
          }
        };
      },
    }),
  }),
});

export const {
  Root: BoardRoot,
  List: BoardList,
  Card: BoardCard,
} = createParts(board, { root: "div", list: "div", card: "div" });
