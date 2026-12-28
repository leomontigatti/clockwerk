import {
  ComboboxChip as ComboboxChipPrimitive,
  ComboboxChipRemove,
  ComboboxChips as ComboboxChipsPrimitive,
  ComboboxClear as ComboboxClearPrimitive,
  ComboboxContent as ComboboxContentPrimitive,
  ComboboxEmpty as ComboboxEmptyPrimitive,
  ComboboxGroupLabel,
  ComboboxGroup as ComboboxGroupPrimitive,
  ComboboxInput as ComboboxInputPrimitive,
  ComboboxItemIndicator,
  ComboboxItem as ComboboxItemPrimitive,
  ComboboxList as ComboboxListPrimitive,
  Combobox as ComboboxPrimitive,
  ComboboxSeparator as ComboboxSeparatorPrimitive,
  ComboboxTrigger as ComboboxTriggerPrimitive,
  ComboboxValue as ComboboxValuePrimitive,
} from "@ui-sdk/react/combobox";
import { CheckIcon, ChevronDownIcon, XIcon } from "lucide-react";
import React from "react";
import { cn } from "#/lib/utils.ts";
import { buttonVariants } from "#/components/ui/button.tsx";
import { inputClassName } from "#/components/ui/input.tsx";
import { InputGroup, InputGroupAddon } from "#/components/ui/input-group.tsx";

/** shadcn/ui's shape: a class string and plain children, around UI SDK's part props. */
type WithClassName<T> = Omit<T, "className" | "children"> & {
  className?: string;
  children?: React.ReactNode;
};

type Items = readonly unknown[];

interface ComboboxShared {
  /** The items the lists inside map over (`ComboboxList`, `ComboboxCollection`). */
  items?: Items;
  setTrigger: (el: HTMLElement | null) => void;
  /** The button that opens the list, when the input sits in the popup. */
  trigger: HTMLElement | null;
}

const ComboboxContext = React.createContext<ComboboxShared | null>(null);

/** Inside the popup: the input there takes focus as it opens. */
const InContentContext = React.createContext(false);

/** A group's own items, for its `ComboboxCollection`. */
const GroupItemsContext = React.createContext<Items | undefined>(undefined);

const labelOf = (item: unknown): string | undefined => {
  if (typeof item === "string") {
    return item;
  }
  if (item && typeof item === "object" && "label" in item) {
    return String(item.label);
  }
  return undefined;
};

const itemValue = (item: unknown) =>
  item && typeof item === "object" && "value" in item ? item.value : item;

// Groups hold their items: UI SDK's (`{ type: "group", label, items }`) and
// the other bases' (`{ value, items }`) alike.
const flatten = (items: Items): unknown[] =>
  items.flatMap((item) =>
    item && typeof item === "object" && Array.isArray((item as { items?: unknown }).items)
      ? flatten((item as { items: unknown[] }).items)
      : [item],
  );

type ComboboxPrimitiveProps<T, Multiple extends boolean | undefined> = React.ComponentProps<
  typeof ComboboxPrimitive<T, Multiple>
>;

/** `Omit` that keeps a union a union, so the single and `multiple` value props stay apart. */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** An entry of `items`, or the items of a group of them, at any depth. */
type ItemIn<Entry> = Entry extends { items: readonly (infer Item)[] } ? ItemIn<Item> : Entry;

/** What a combobox with no `value` or `defaultValue` holds: an item of `items`, else a string. */
declare const fromItems: unique symbol;
type FromItems = typeof fromItems;

type ValueOf<T, ItemList> = [T] extends [FromItems]
  ? [ItemList] extends [Items]
    ? ItemIn<ItemList[number]>
    : string
  : T;

export type ComboboxProps<
  T = string,
  Multiple extends boolean | undefined = false,
  ItemList extends Items | undefined = undefined,
> = DistributiveOmit<ComboboxPrimitiveProps<ValueOf<T, ItemList>, Multiple>, "items"> & {
  /**
   * The items `ComboboxList` maps over when its child is a function: strings,
   * `{ value, label }` objects, or groups of them (`{ type: "group", label,
   * items }`, or `{ value, items }`). UI SDK hides the ones that don't match
   * as you type. Without `value` or `defaultValue`, they give the value its
   * type.
   */
  items?: ItemList;
  /** The other bases' name for `onQueryChange`. */
  onInputValueChange?: ComboboxPrimitiveProps<ValueOf<T, ItemList>, Multiple>["onQueryChange"];
  /** The other bases' name for `itemToValue`. */
  itemToStringValue?: (value: ValueOf<T, ItemList>) => string;
  /** The other bases' name for `itemToLabel`. */
  itemToStringLabel?: (value: ValueOf<T, ItemList>) => string;
};

/**
 * The list renders where it's written, in the top layer, so it takes the
 * page's direction, theme and style from there; a `container` renders it
 * there instead.
 *
 * With the input in the popup and a `ComboboxTrigger` showing the value,
 * each open starts from an empty search and focus goes back to the trigger
 * after closing, unless `query` is controlled.
 *
 * The value's type is `value`'s or `defaultValue`'s, else an item of `items`
 * (a group's, for groups), else `string`.
 */
export const Combobox = <
  T = FromItems,
  Multiple extends boolean | undefined = false,
  ItemList extends Items | undefined = undefined,
>(
  props: ComboboxProps<T, Multiple, ItemList>,
) => {
  const {
    items,
    onInputValueChange,
    itemToStringValue,
    itemToStringLabel,
    itemToLabel,
    itemToValue,
    query,
    onQueryChange,
    onOpenChange,
    onOpenChangeComplete,
    ...rest
  } = props;
  type Value = ValueOf<T, ItemList>;
  const [trigger, setTrigger] = React.useState<HTMLElement | null>(null);
  const [popupQuery, setPopupQuery] = React.useState("");
  const shared = React.useMemo(() => ({ items, setTrigger, trigger }), [items, trigger]);
  const inPopup = trigger !== null && query === undefined;
  const all = React.useMemo(() => (items ? flatten(items) : []), [items]);
  const label =
    itemToLabel ??
    itemToStringLabel ??
    (items
      ? (value: Value) =>
          // The item's label first: a string value is its item's key, not its text.
          labelOf(all.find((item) => itemValue(item) === itemValue(value))) ??
          labelOf(value) ??
          String(itemValue(value))
      : undefined);
  const changeQuery = onQueryChange ?? onInputValueChange;

  return (
    <ComboboxContext.Provider value={shared}>
      <ComboboxPrimitive<Value, Multiple>
        itemToLabel={label}
        itemToValue={itemToValue ?? itemToStringValue}
        onOpenChange={(open, details) => {
          if (open && inPopup) {
            setPopupQuery("");
          }
          onOpenChange?.(open, details);
        }}
        onOpenChangeComplete={(open) => {
          if (!open && inPopup) {
            trigger.focus();
          }
          onOpenChangeComplete?.(open);
        }}
        onQueryChange={(next, details) => {
          if (inPopup) {
            setPopupQuery(next);
          }
          changeQuery?.(next, details);
        }}
        query={inPopup ? popupQuery : query}
        {...(rest as ComboboxPrimitiveProps<Value, Multiple>)}
      />
    </ComboboxContext.Provider>
  );
};

export const ComboboxValue = (
  props: Omit<React.ComponentProps<typeof ComboboxValuePrimitive>, "children"> & {
    /** What shows while nothing is selected. */
    placeholder?: string;
    /** The value's content, or a function of the selected value (a list with `multiple`). */
    children?: React.ReactNode | ((value: unknown) => React.ReactNode);
  },
) => {
  const { placeholder, children, ...rest } = props;

  return (
    <ComboboxValuePrimitive {...rest}>
      {(state) =>
        typeof children === "function"
          ? children(state.value)
          : (children ?? (state.label || placeholder))
      }
    </ComboboxValuePrimitive>
  );
};

type TriggerProps = WithClassName<React.ComponentProps<typeof ComboboxTriggerPrimitive>>;

/** The button that opens the list. On its own, it shows the value and the input goes in the popup. */
export const ComboboxTrigger = (props: TriggerProps) => {
  const { className, children, ref, ...rest } = props;
  const shared = React.useContext(ComboboxContext);
  const setTrigger = shared?.setTrigger;
  const setRef = React.useCallback(
    (el: HTMLButtonElement | null) => {
      setTrigger?.(el);
      if (typeof ref === "function") {
        ref(el);
      } else if (ref) {
        ref.current = el;
      }
    },
    [ref, setTrigger],
  );

  return (
    <ComboboxTriggerPrimitive
      className={cn("[&_svg:not([class*='size-'])]:size-4", className)}
      ref={setRef}
      {...rest}
    >
      {children}
      <ChevronDownIcon
        aria-hidden="true"
        className="text-muted-foreground size-4 pointer-events-none"
      />
    </ComboboxTriggerPrimitive>
  );
};

/**
 * An icon button in the input's group, drawn as `InputGroupButton` is. A
 * class, not that component through `render`: UI SDK's part keeps its own
 * slot, state and handlers on a plain button.
 */
const inputButtonClassName = cn(
  buttonVariants({ size: "icon-xs", variant: "ghost" }),
  "gap-2 text-sm size-6 rounded-[calc(var(--radius)-3px)] p-0 has-[>svg]:p-0 flex items-center shadow-none",
);

export const ComboboxClear = (
  props: WithClassName<React.ComponentProps<typeof ComboboxClearPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <ComboboxClearPrimitive
      aria-label="Borrar"
      className={cn(inputButtonClassName, "cn-combobox-clear", className)}
      data-size="icon-xs"
      data-variant="ghost"
      {...rest}
    >
      <XIcon aria-hidden="true" className="cn-combobox-clear-icon pointer-events-none" />
    </ComboboxClearPrimitive>
  );
};

/**
 * The input, in an input group with the button that opens the list and,
 * with `showClear`, one that clears it. In the popup it takes focus as the
 * popup opens.
 */
export const ComboboxInput = (
  props: WithClassName<React.ComponentProps<typeof ComboboxInputPrimitive>> & {
    /** Shows the button that opens the list. */
    showTrigger?: boolean;
    /** Shows a button that clears the input. */
    showClear?: boolean;
    children?: React.ReactNode;
  },
) => {
  const {
    className,
    children,
    disabled = false,
    showTrigger = true,
    showClear = false,
    ...rest
  } = props;
  const inContent = React.useContext(InContentContext);
  // In the popup, nothing labels the input but its placeholder.
  const named = !inContent || rest["aria-label"] || rest["aria-labelledby"] || rest.id;

  return (
    <InputGroup className={cn("cn-combobox-input w-auto", className)}>
      <ComboboxInputPrimitive
        aria-label={named ? undefined : rest.placeholder}
        autoFocus={inContent}
        className={cn(
          inputClassName,
          "rounded-none border-0 bg-transparent shadow-none ring-0 focus-visible:ring-0 disabled:bg-transparent not-focus-visible:aria-invalid:ring-0 dark:bg-transparent dark:disabled:bg-transparent flex-1",
        )}
        disabled={disabled}
        // The styles ring the group while its control has focus, by this slot.
        render={<input data-slot="input-group-control" />}
        {...rest}
      />
      <InputGroupAddon align="inline-end">
        {showTrigger ? (
          <ComboboxTriggerPrimitive
            className={cn(
              inputButtonClassName,
              "[&_svg:not([class*='size-'])]:size-4 group-has-data-[slot=combobox-clear]/input-group:hidden aria-expanded:bg-transparent aria-expanded:shadow-none data-pressed:bg-transparent",
            )}
            data-size="icon-xs"
            data-variant="ghost"
            disabled={disabled}
          >
            <ChevronDownIcon
              aria-hidden="true"
              className="text-muted-foreground size-4 pointer-events-none"
            />
          </ComboboxTriggerPrimitive>
        ) : null}
        {showClear ? <ComboboxClear disabled={disabled} /> : null}
      </InputGroupAddon>
      {children}
    </InputGroup>
  );
};

type AnchorProp = React.ComponentProps<typeof ComboboxContentPrimitive>["anchor"];

type ComboboxContentProps = WithClassName<
  Omit<React.ComponentProps<typeof ComboboxContentPrimitive>, "anchor">
> & {
  /** What the list opens against: an element, a ref to one (`useComboboxAnchor`), a selector or a point. */
  anchor?: AnchorProp | React.RefObject<HTMLElement | null>;
};

const isRef = (
  anchor: ComboboxContentProps["anchor"],
): anchor is React.RefObject<HTMLElement | null> =>
  typeof anchor === "object" &&
  anchor !== null &&
  "current" in anchor &&
  !("getBoundingClientRect" in anchor);

/**
 * The popup, against the input (or the chips, or the trigger). UI SDK marks
 * how it's used, `data-modality` (the keyboard or the pointer), so the style
 * can ring the highlighted item only for the keyboard.
 */
export const ComboboxContent = (props: ComboboxContentProps) => {
  const {
    className,
    side = "bottom",
    sideOffset = 6,
    align = "start",
    alignOffset = 0,
    collisionPadding = 8,
    anchor,
    ...rest
  } = props;
  const shared = React.useContext(ComboboxContext);
  // A ref is read on every check, so the chips it points at can move.
  const resolved = React.useMemo<AnchorProp>(() => {
    if (isRef(anchor)) {
      return {
        getBoundingClientRect: () =>
          anchor.current?.getBoundingClientRect() ?? new DOMRect(0, 0, 0, 0),
      };
    }
    return anchor ?? shared?.trigger ?? undefined;
  }, [anchor, shared?.trigger]);

  return (
    <InContentContext.Provider value={true}>
      <ComboboxContentPrimitive
        align={align}
        alignOffset={alignOffset}
        anchor={resolved}
        className={cn(
          "bg-popover text-popover-foreground data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 data-[side=bottom]:slide-in-from-top-2 data-[side=left]:slide-in-from-right-2 data-[side=right]:slide-in-from-left-2 data-[side=top]:slide-in-from-bottom-2 ring-foreground/10 *:data-[slot=input-group]:bg-input/30 *:data-[slot=input-group]:border-input/30 rounded-lg shadow-md ring-1 duration-100 *:data-[slot=input-group]:m-1 *:data-[slot=input-group]:mb-0 *:data-[slot=input-group]:h-8 *:data-[slot=input-group]:shadow-none data-[side=inline-start]:slide-in-from-end-2 data-[side=inline-end]:slide-in-from-start-2 cn-menu-target cn-menu-translucent group/combobox-content relative z-50 flex max-h-(--available-height) w-(--anchor-width) min-w-[calc(var(--anchor-width)+--spacing(7))] max-w-(--available-width) origin-(--transform-origin) flex-col overflow-hidden outline-none transition-[opacity,scale] data-[chips=true]:min-w-(--anchor-width)",
          className,
        )}
        collisionPadding={collisionPadding}
        data-chips={!!anchor}
        side={side}
        sideOffset={sideOffset}
        {...rest}
      />
    </InContentContext.Provider>
  );
};

/**
 * A child mapping the combobox's `items`. Their type is the root's, which a
 * part outside its generics can't know: an untyped `(item) => …` gets `any`.
 */
type ItemRenderer = (item: unknown, index: number) => React.ReactNode;

type ComboboxListProps = Omit<
  WithClassName<React.ComponentProps<typeof ComboboxListPrimitive>>,
  "children"
> & {
  /** The options, or a function the combobox's `items` map through. */
  children?: React.ReactNode | ItemRenderer;
};

export const ComboboxList = (props: ComboboxListProps) => {
  const { className, children, ...rest } = props;
  const shared = React.useContext(ComboboxContext);
  const options =
    typeof children === "function"
      ? (shared?.items ?? []).map((item, index) => children(item, index))
      : children;

  return (
    <ComboboxListPrimitive
      className={cn(
        "no-scrollbar max-h-[min(calc(--spacing(72)---spacing(9)),calc(var(--available-height)---spacing(9)))] scroll-py-1 p-1 data-empty:p-0 min-h-0 flex-1 overflow-y-auto overscroll-contain outline-none [--available-height:inherit]",
        className,
      )}
      {...rest}
    >
      {options}
    </ComboboxListPrimitive>
  );
};

type ComboboxItemProps<T> = WithClassName<React.ComponentProps<typeof ComboboxItemPrimitive<T>>>;

/** An option: `data-highlighted` while the arrows or the pointer are on it, a check while it's chosen. */
export const ComboboxItem = <T = string,>(props: ComboboxItemProps<T>) => {
  const { className, children, ...rest } = props;

  return (
    <ComboboxItemPrimitive<T>
      className={cn(
        "data-highlighted:bg-accent data-highlighted:text-accent-foreground not-data-[variant=destructive]:data-highlighted:**:text-accent-foreground gap-2 rounded-md py-1 pe-8 ps-1.5 text-sm [&_svg:not([class*='size-'])]:size-4 relative flex w-full cursor-default select-none items-center outline-hidden data-disabled:pointer-events-none data-disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0",
        className,
      )}
      {...rest}
    >
      {children}
      <ComboboxItemIndicator className="pointer-events-none absolute end-2 flex size-4 items-center justify-center">
        <CheckIcon
          aria-hidden="true"
          className="cn-combobox-item-indicator-icon pointer-events-none"
        />
      </ComboboxItemIndicator>
    </ComboboxItemPrimitive>
  );
};

/** A group of options, hidden while none of them matches. */
export const ComboboxGroup = (
  props: WithClassName<React.ComponentProps<typeof ComboboxGroupPrimitive>> & {
    /** The group's items, which its `ComboboxCollection` maps through. */
    items?: Items;
  },
) => {
  const { className, items, ...rest } = props;

  return (
    <GroupItemsContext.Provider value={items}>
      <ComboboxGroupPrimitive className={cn("cn-combobox-group", className)} {...rest} />
    </GroupItemsContext.Provider>
  );
};

/** A group's heading (shadcn/ui's name; UI SDK calls it `ComboboxGroupLabel`). */
export const ComboboxLabel = (
  props: WithClassName<React.ComponentProps<typeof ComboboxGroupLabel>>,
) => {
  const { className, ...rest } = props;

  return (
    <ComboboxGroupLabel
      className={cn("text-muted-foreground px-2 py-1.5 text-xs", className)}
      {...rest}
    />
  );
};

/** Maps its group's `items` through its child. */
export const ComboboxCollection = (props: { children: ItemRenderer }) => {
  const items = React.useContext(GroupItemsContext) ?? [];

  return <>{items.map((item, index) => props.children(item, index))}</>;
};

/** Says there's no match: UI SDK keeps it in the page as a live region, `data-empty` while it speaks. */
export const ComboboxEmpty = (
  props: WithClassName<React.ComponentProps<typeof ComboboxEmptyPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <ComboboxEmptyPrimitive
      className={cn(
        "text-muted-foreground hidden w-full justify-center py-2 text-center text-sm data-empty:flex group-data-empty/combobox-content:flex",
        className,
      )}
      {...rest}
    />
  );
};

export const ComboboxSeparator = (
  props: WithClassName<React.ComponentProps<typeof ComboboxSeparatorPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <ComboboxSeparatorPrimitive className={cn("bg-border -mx-1 my-1 h-px", className)} {...rest} />
  );
};

/** The field the chips of a `multiple` combobox sit in, with their input. */
export const ComboboxChips = (
  props: WithClassName<React.ComponentProps<typeof ComboboxChipsPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <ComboboxChipsPrimitive
      className={cn(
        "dark:bg-input/30 border-input focus-within:border-ring focus-within:ring-ring/50 has-aria-invalid:ring-destructive/20 dark:has-aria-invalid:ring-destructive/40 has-aria-invalid:border-destructive dark:has-aria-invalid:border-destructive/50 min-h-8 gap-1 rounded-lg border bg-transparent px-2.5 py-1 text-sm transition-colors focus-within:ring-3 has-aria-invalid:ring-3 has-data-[slot=combobox-chip]:px-1 flex flex-wrap items-center bg-clip-padding",
        className,
      )}
      {...rest}
    />
  );
};

export const ComboboxChip = <T = string,>(
  props: WithClassName<React.ComponentProps<typeof ComboboxChipPrimitive<T>>> & {
    /** Shows a button that removes the chip. */
    showRemove?: boolean;
  },
) => {
  const { className, children, showRemove = true, ...rest } = props;

  return (
    <ComboboxChipPrimitive<T>
      className={cn(
        "bg-muted text-foreground h-[calc(--spacing(5.25))] gap-1 rounded-sm px-1.5 text-xs font-medium has-data-[slot=combobox-chip-remove]:pe-0 flex w-fit items-center justify-center whitespace-nowrap has-disabled:pointer-events-none has-disabled:cursor-not-allowed has-disabled:opacity-50",
        className,
      )}
      {...rest}
    >
      {(state) => (
        <>
          {children}
          {showRemove ? (
            <ComboboxChipRemove
              // Named by the value's label (`itemToLabel`, its item's label),
              // as the chip itself is, not by the raw value.
              aria-label={`Quitar ${state.label || (typeof children === "string" ? children : "")}`.trim()}
              className={cn(
                buttonVariants({ size: "icon-xs", variant: "ghost" }),
                "-ms-1 opacity-50 hover:opacity-100",
              )}
            >
              <XIcon
                aria-hidden="true"
                className="cn-combobox-chip-indicator-icon pointer-events-none"
              />
            </ComboboxChipRemove>
          ) : null}
        </>
      )}
    </ComboboxChipPrimitive>
  );
};

export const ComboboxChipsInput = (
  props: WithClassName<React.ComponentProps<typeof ComboboxInputPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <ComboboxInputPrimitive
      className={cn(
        "cn-combobox-chip-input min-w-16 flex-1 bg-transparent outline-none placeholder:text-muted-foreground",
        className,
      )}
      {...rest}
    />
  );
};

export const useComboboxAnchor = () => React.useRef<HTMLDivElement | null>(null);
