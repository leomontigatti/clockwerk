import {
  type ChangeDetails,
  createChange,
  createController,
  createRovingFocus,
  definePrimitive,
} from "@ui-sdk/core";
import { type PartProps, renderElement, usePart, usePrimitive } from "@ui-sdk/react/primitive";
import { CheckIcon } from "lucide-react";
import React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * A stepper, built on UI SDK's behaviours as its own primitive, as UI SDK's
 * patterns describe one: a list of buttons with one tab stop (the current
 * step's), the arrow keys moving focus between them by the orientation and
 * the reading direction, wrapping round, and Enter or Space going to the
 * step, so a wizard never jumps ahead on its own. The current step's
 * trigger is `aria-current="step"`; a step a `linear` stepper can't reach
 * yet is `aria-disabled`. Each part is marked `data-complete`,
 * `data-current` or `data-incomplete`. The value is the current step from
 * 0, and `count` once every step is done. `details.cancel()` in
 * `onValueChange` refuses a move, like past a step that isn't valid.
 */

/** Why the step changed. `item-press` and `imperative` are UI SDK's shared reasons. */
export type StepsValueChangeReason = "item-press" | "next-press" | "previous-press" | "imperative";

type StepsOrientation = "horizontal" | "vertical";

/** What the root's class and children functions get. */
export interface StepsState {
  /** Whether every step is done: `value` is `count`. */
  completed: boolean;
  /** How many steps there are. */
  count: number;
  /** Which way the steps run. */
  orientation: StepsOrientation;
  /** The current step, from 0, or `count` once every step is done. */
  value: number;
}

/** Drives a mounted stepper from anywhere: pass it as `controller`. */
export interface StepsController {
  /** Moves focus to the current step's trigger. */
  focus: () => void;
  /** The current step, from 0, or `count` once every step is done. */
  getValue: () => number;
  /** Goes to the next step, or past the last. False when canceled or at the end. */
  next: () => boolean;
  /** Goes back a step. False when canceled or at the start. */
  previous: () => boolean;
  /** Goes back to the first step. */
  reset: () => boolean;
  /** Goes to a step, from 0 up to `count`. */
  setValue: (value: number) => boolean;
}

/** One controller per mounted stepper. */
export const createStepsController = () => createController<StepsController>();

interface StepsPrimitiveOptions {
  controller?: StepsController;
  count?: number;
  defaultValue?: number;
  linear?: boolean;
  onValueChange?: (value: number, details: ChangeDetails<StepsValueChangeReason>) => void;
  orientation?: StepsOrientation;
  value?: number;
}

interface StepsStore {
  count: number;
  focused: string | null;
  linear: boolean;
  orientation: StepsOrientation;
  value: number;
}

interface IndexProps {
  value: string;
}

interface Disableable {
  disabled?: boolean;
}

const clamp = (step: number, count: number) => Math.min(Math.max(Math.trunc(step), 0), count);

/** The list's one tab stop: the current step, or the last once every step is done. */
const holdsStop = (state: StepsStore, key: string) =>
  Number(key) === Math.min(state.value, state.count - 1);

const progress = (state: StepsStore, index: number) => ({
  "data-complete": index < state.value ? "" : undefined,
  "data-current": index === state.value ? "" : undefined,
  "data-incomplete": index > state.value ? "" : undefined,
});

const triggerId = (id: string, index: number) => `${id}-trigger-${index}`;

const contentId = (id: string, index: number) => `${id}-content-${index}`;

const stepsPrimitive = definePrimitive({
  agent: { actions: ["setValue", "next", "previous", "reset"] },
  api: (context) => {
    const { store } = context;
    const change = createChange(context);
    // In a linear stepper, a step past the current one isn't reachable yet.
    const unreachable = (state: StepsStore, index: number) => state.linear && index > state.value;

    const roving = createRovingFocus<StepsStore, IndexProps & Disableable>(context, {
      claims: (state, item) => holdsStop(state, item.key),
      disabled: (item) => unreachable(store.get(), Number(item.key)),
      focusable: (item) => !item.props.disabled,
      key: "focused",
      loop: () => true,
      orientation: () => store.get().orientation,
      preferred: (item) => holdsStop(store.get(), item.key),
      remember: false,
      slot: "trigger",
    });

    const go = (step: number, reason: StepsValueChangeReason, event?: Event) => {
      const { count, value } = store.get();
      const next = clamp(step, count);
      return next !== value && change("value", next, { event, reason });
    };

    return {
      focus: () => {
        const { count, value } = store.get();
        context.element("trigger", String(Math.min(value, count - 1)))?.focus();
      },
      getValue: () => store.get().value,
      internal: {
        go,
        keydown(event: KeyboardEvent, el: HTMLElement) {
          if (event.altKey || event.ctrlKey || event.metaKey) {
            return;
          }
          roving.keydown(event, el);
        },
        roving,
        unreachable,
      },
      next: (event?: Event) =>
        go(store.get().value + 1, event ? "next-press" : "imperative", event),
      previous: (event?: Event) =>
        go(store.get().value - 1, event ? "previous-press" : "imperative", event),
      reset: () => go(0, "imperative"),
      setValue: (step: number) => go(step, "imperative"),
    };
  },
  controlled: ["value"],
  name: "steps",
  options: {
    controller: "value",
    count: "number",
    defaultValue: "number",
    linear: "boolean",
    onValueChange: "callback",
    orientation: "string",
    value: "number",
  },
  slots: (slot) => ({
    "completed-content": slot({
      attrs: (state, { id }) => {
        const completed = state.value === state.count;
        return {
          "data-orientation": state.orientation,
          "data-state": completed ? "open" : "closed",
          hidden: completed ? undefined : "",
          id: contentId(id, state.count),
          tabindex: "-1",
        };
      },
    }),
    content: slot<IndexProps>({
      attrs: (state, { id, key }) => {
        const index = Number(key);
        return {
          "aria-labelledby": triggerId(id, index),
          "data-orientation": state.orientation,
          "data-state": index === state.value ? "open" : "closed",
          hidden: index === state.value ? undefined : "",
          id: contentId(id, index),
          tabindex: "-1",
        };
      },
      props: { value: "string" },
      role: "group",
    }),
    indicator: slot<IndexProps>({
      attrs: (state, { key }) => ({
        ...progress(state, Number(key)),
        "aria-hidden": "true",
      }),
      props: { value: "string" },
    }),
    item: slot<IndexProps>({
      attrs: (state, { key }) => ({
        ...progress(state, Number(key)),
        "data-orientation": state.orientation,
      }),
      props: { value: "string" },
      role: "listitem",
    }),
    list: slot({
      attrs: (state) => ({
        "data-orientation": state.orientation,
      }),
      role: "list",
    }),
    next: slot({
      attrs: (state) => {
        const unavailable = state.value >= state.count;
        return {
          "aria-disabled": unavailable ? "true" : undefined,
          "data-disabled": unavailable ? "" : undefined,
          type: "button",
        };
      },
      press: ({ api, store }, event) => {
        const { value, count } = store.get();
        if (value < count) {
          api.next(event);
        }
      },
    }),
    previous: slot({
      attrs: (state) => ({
        "aria-disabled": state.value > 0 ? undefined : "true",
        "data-disabled": state.value > 0 ? undefined : "",
        type: "button",
      }),
      press: ({ api, store }, event) => {
        if (store.get().value > 0) {
          api.previous(event);
        }
      },
    }),
    root: slot<object, StepsState>({
      attrs: (state) => ({
        "data-complete": state.value === state.count ? "" : undefined,
        "data-orientation": state.orientation,
      }),
      state: (state) => ({
        completed: state.value === state.count,
        count: state.count,
        orientation: state.orientation,
        value: state.value,
      }),
    }),
    separator: slot<IndexProps>({
      attrs: (state, { key }) => ({
        ...progress(state, Number(key)),
        "data-orientation": state.orientation,
      }),
      props: { value: "string" },
    }),
    trigger: slot<IndexProps & Disableable>({
      attrs: (state, part) => {
        const index = Number(part.key);
        return {
          ...progress(state, index),
          "aria-current": index === state.value ? "step" : undefined,
          "aria-disabled": part.api.internal.unreachable(state, index) ? "true" : undefined,
          "data-disabled": part.props.disabled ? "" : undefined,
          "data-orientation": state.orientation,
          "data-state": index === state.value ? "open" : "closed",
          disabled: part.props.disabled ? "" : undefined,
          id: triggerId(part.id, index),
          tabindex: part.api.internal.roving.tabIndex(state, part),
          type: "button",
        };
      },
      bind: (el, part) => part.api.internal.roving.bind(el, part),
      focus: "roving",
      keys: (state) => [
        ...(state.orientation === "vertical"
          ? ["ArrowUp", "ArrowDown"]
          : ["ArrowLeft", "ArrowRight"]),
        "Home",
        "End",
      ],
      on: {
        keydown: (event, { el, api }) => {
          if (el) {
            api.internal.keydown(event, el);
          }
        },
      },
      press: ({ api, key, props, store }, event) => {
        const index = Number(key);
        if (props.disabled || api.internal.unreachable(store.get(), index)) {
          return;
        }
        api.internal.go(index, "item-press", event);
      },
      props: {
        disabled: "boolean",
        value: "string",
      },
    }),
  }),
  state: (options: StepsPrimitiveOptions): StepsStore => {
    const count = Math.max(options.count ?? 1, 1);
    return {
      count,
      focused: null,
      linear: options.linear ?? false,
      orientation: options.orientation ?? "horizontal",
      value: clamp(options.value ?? options.defaultValue ?? 0, count),
    };
  },
  sync: (options) => {
    const synced = {
      count: Math.max(options.count ?? 1, 1),
      linear: options.linear ?? false,
      orientation: options.orientation ?? "horizontal",
    };
    return options.value === undefined ? synced : { ...synced, value: options.value };
  },
});

/** The index of the item around a trigger, indicator or separator, as a part key. */
const StepsItemContext = React.createContext("0");

/** A part's props, with a class string merged into its own classes. */
type WithClassName<T> = Omit<T, "className"> & { className?: string };

export type StepsProps = WithClassName<
  Omit<PartProps<"div", StepsState>, "defaultValue" | "onChange" | "onSelect">
> & {
  /** A controller from `createStepsController()`, to move from anywhere. */
  controller?: StepsController;
  /**
   * How many steps there are.
   *
   * @default 1
   */
  count?: number;
  /**
   * The step it starts on, from 0, when uncontrolled.
   *
   * @default 0
   */
  defaultValue?: number;
  /**
   * Steps are done in order: a trigger can't jump past the current step.
   *
   * @default false
   */
  linear?: boolean;
  /**
   * Runs when the step wants to change. `details.reason` says why, and
   * `details.cancel()` refuses it, like past a step that isn't valid.
   */
  onValueChange?: (value: number, details: ChangeDetails<StepsValueChangeReason>) => void;
  /**
   * Which way the steps run, and which arrow keys move between them.
   *
   * @default "horizontal"
   */
  orientation?: StepsOrientation;
  /** The current step, from 0, or `count` once every step is done. Pass it to control the stepper. */
  value?: number;
};

/** The root. Its children may be a function of the state, `{ value, count, completed }`. */
export const Steps = (props: StepsProps) => {
  const {
    className,
    controller,
    count = 1,
    defaultValue,
    linear,
    onValueChange,
    orientation,
    value,
    ...rest
  } = props;
  const handle = usePrimitive(stepsPrimitive, {
    controller,
    count,
    defaultValue,
    linear,
    onValueChange,
    orientation,
    value,
  });

  return usePart(
    handle,
    "root",
    {},
    {
      ...rest,
      className: cn(
        "gap-4 [--steps-gutter:--spacing(2)] [--steps-icon-size:--spacing(4)] [--steps-size:--spacing(8)] data-[orientation=vertical]:min-h-32 data-[orientation=vertical]:gap-8 flex flex-col data-[orientation=vertical]:flex-row",
        className,
      ),
    },
    "div",
  );
};

export const StepsList = (props: WithClassName<PartProps<"div">>) => {
  const { className, ...rest } = props;

  return usePart(
    stepsPrimitive,
    "list",
    {},
    {
      ...rest,
      className: cn(
        "cn-steps-list flex data-[orientation=vertical]:flex-col data-[orientation=vertical]:items-start data-[orientation=horizontal]:items-center data-[orientation=horizontal]:justify-between",
        className,
      ),
    },
    "div",
  );
};

export interface StepsItemProps extends WithClassName<PartProps<"div">> {
  /** The step's position, from 0. */
  index: number;
}

export const StepsItem = (props: StepsItemProps) => {
  const { index, className, ...rest } = props;

  return (
    <StepsItemContext.Provider value={String(index)}>
      {usePart(
        stepsPrimitive,
        "item",
        { value: String(index) },
        {
          ...rest,
          className: cn(
            "cn-steps-item group/step relative flex flex-1 last:flex-initial data-[orientation=vertical]:items-start data-[orientation=horizontal]:items-center last:**:data-[slot=steps-separator]:hidden",
            className,
          ),
        },
        "div",
      )}
    </StepsItemContext.Provider>
  );
};

export interface StepsTriggerProps extends WithClassName<Omit<PartProps<"button">, "disabled">> {
  /** Can't be focused or pressed, like a step that's still loading. */
  disabled?: boolean;
}

/**
 * Goes to its step. The list is one tab stop: the current step's trigger, or
 * the last one once every step is done. On a coarse pointer its target is
 * at least 44px.
 */
export const StepsTrigger = (props: StepsTriggerProps) => {
  const { className, disabled, ...rest } = props;

  return usePart(
    stepsPrimitive,
    "trigger",
    { disabled, value: React.useContext(StepsItemContext) },
    {
      ...rest,
      className: cn(
        "gap-3 rounded-full data-disabled:opacity-64 group/steps-trigger relative inline-flex not-disabled:not-aria-disabled:cursor-pointer items-center text-start outline-none pointer-coarse:after:absolute pointer-coarse:after:inset-x-[min(0px,calc((100%-2.75rem)/2))] pointer-coarse:after:inset-y-[min(0px,calc((100%-2.75rem)/2))] disabled:pointer-events-none",
        className,
      ),
    },
    "button",
  );
};

/** The step's number or icon, which a check replaces once the step is done. */
export const StepsIndicator = (
  props: WithClassName<Omit<PartProps<"div">, "children">> & {
    children?: React.ReactNode;
  },
) => {
  const { className, children, ...rest } = props;

  return usePart(
    stepsPrimitive,
    "indicator",
    { value: React.useContext(StepsItemContext) },
    {
      ...rest,
      children: (
        <>
          <span className="flex in-data-complete:hidden items-center justify-center">
            {children}
          </span>
          <CheckIcon aria-hidden="true" className="in-data-complete:block hidden" />
        </>
      ),
      className: cn(
        "rounded-full border bg-muted text-sm font-medium text-muted-foreground transition-colors group-focus-visible/steps-trigger:ring-[3px] group-focus-visible/steps-trigger:ring-ring/32 data-complete:border-primary data-complete:bg-primary data-complete:text-primary-foreground data-current:border-primary data-current:bg-primary data-current:text-primary-foreground motion-reduce:transition-none [&_svg:not([class*='size-'])]:size-(--steps-icon-size) flex size-(--steps-size) shrink-0 items-center justify-center tabular-nums [&_svg]:shrink-0",
        className,
      ),
    },
    "div",
  );
};

/** The line to the next step, marked `data-complete` once this step is done. */
export const StepsSeparator = (props: WithClassName<PartProps<"div">>) => {
  const { className, ...rest } = props;

  return usePart(
    stepsPrimitive,
    "separator",
    { value: React.useContext(StepsItemContext) },
    {
      ...rest,
      className: cn(
        "rounded-full bg-border transition-colors data-complete:bg-primary data-[orientation=horizontal]:h-0.5 data-[orientation=vertical]:w-0.5 motion-reduce:transition-none flex-1 data-[orientation=vertical]:absolute data-[orientation=vertical]:start-[calc(var(--steps-size)/2-1px)] data-[orientation=vertical]:top-[calc(var(--steps-size)+var(--steps-gutter))] data-[orientation=horizontal]:mx-(--steps-gutter) data-[orientation=vertical]:h-full data-[orientation=vertical]:max-h-[calc(100%-(var(--steps-size)+var(--steps-gutter)*2))]",
        className,
      ),
    },
    "div",
  );
};

export const StepsTitle = (props: WithClassName<PartProps<"span">>) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "span",
    {
      ...rest,
      className: cn("text-sm leading-none font-medium", className),
      "data-slot": "steps-title",
    },
    render,
  );
};

export const StepsDescription = (props: WithClassName<PartProps<"span">>) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "span",
    {
      ...rest,
      className: cn("text-xs text-muted-foreground", className),
      "data-slot": "steps-description",
    },
    render,
  );
};

export interface StepsContentProps extends WithClassName<PartProps<"div">> {
  /** The step it shows for, from 0. */
  index: number;
}

/**
 * Shown while its step is current. Out of the tab order: a wizard moves
 * focus into it by script, and Tab goes on to its own fields.
 */
export const StepsContent = (props: StepsContentProps) => {
  const { index, className, ...rest } = props;

  return usePart(
    stepsPrimitive,
    "content",
    { value: String(index) },
    {
      ...rest,
      className: cn("cn-steps-content data-[orientation=vertical]:flex-1", className),
    },
    "div",
  );
};

/** Shown once every step is done, out of the tab order as `StepsContent` is. */
export const StepsCompletedContent = (props: WithClassName<PartProps<"div">>) => {
  const { className, ...rest } = props;

  return usePart(
    stepsPrimitive,
    "completed-content",
    {},
    {
      ...rest,
      className: cn("cn-steps-content data-[orientation=vertical]:flex-1", className),
    },
    "div",
  );
};

/**
 * Goes back a step. `aria-disabled` rather than `disabled` on the first
 * step, so focus stays on it.
 */
export const StepsPrevious = (props: PartProps<"button">) =>
  usePart(stepsPrimitive, "previous", {}, props, "button");

/**
 * Goes on a step, and past the last once it's done. `aria-disabled` rather
 * than `disabled` then, so focus doesn't drop to the page.
 */
export const StepsNext = (props: PartProps<"button">) =>
  usePart(stepsPrimitive, "next", {}, props, "button");
