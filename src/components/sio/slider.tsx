"use client";

import {
  createSliderController,
  SliderControl,
  SliderIndicator,
  Slider as SliderPrimitive,
  SliderThumb,
  SliderTrack,
  type SliderValueChangeDetails,
  type SliderValueCommitDetails,
  SliderValue as SliderValuePrimitive,
} from "@ui-sdk/react/slider";
import type React from "react";
import {
  createContext,
  useContext,
  useId,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { cn } from "#/lib/utils";
import { Label } from "#/components/sio/label.tsx";

type Value = number | readonly number[];

type SliderPrimitiveProps = React.ComponentProps<typeof SliderPrimitive>;

export type SliderProps = Omit<
  SliderPrimitiveProps,
  "className" | "children" | "defaultValue" | "onValueChange" | "onValueCommit" | "value"
> & {
  children?: React.ReactNode;
  className?: string;
  /** The value at first: a number, or one number per thumb, like `[20, 80]`. */
  defaultValue?: Value;
  /** Names each thumb, by its index. Wins over the slider's `aria-label`. */
  getAriaLabel?: (index: number) => string;
  /** What a screen reader says for a thumb's value. */
  getAriaValueText?: (formattedValue: string, value: number, index: number) => string;
  /** Base UI's name for `minStepsBetweenThumbs`. */
  minStepsBetweenValues?: number;
  /** Runs while the value changes: on every step of a drag or a key. */
  onValueChange?: (value: Value, details: SliderValueChangeDetails) => void;
  /** Runs once an interaction that changed the value ends. For saving. */
  onValueCommit?: (value: Value, details: SliderValueCommitDetails) => void;
  /** Base UI's name for `onValueCommit`. */
  onValueCommitted?: (value: Value, details: SliderValueCommitDetails) => void;
  /**
   * Where a thumb sits on its value: `edge`, the default, keeps it inside the
   * track at both ends; `center` centers it there, half of it past each end.
   */
  thumbAlignment?: SliderPrimitiveProps["thumbAlignment"];
  /** The value: a number, or one number per thumb. Pass it to control the slider. */
  value?: Value;
};

/**
 * Inside `Slider`: its id, for a `SliderLabel` to point at, and where the
 * label hands up its own id, which names each thumb of a range (UI SDK's
 * label names a range's group, and a single thumb).
 */
const SliderLabelContext = createContext<{
  /** Focuses the first thumb, as a press on a label does. */
  focus: () => void;
  setLabelId: React.Dispatch<React.SetStateAction<string | undefined>>;
  sliderId: string;
} | null>(null);

/**
 * UI SDK's `format` makes both what `SliderValue` shows and each thumb's
 * `aria-valuetext`, so `getAriaValueText` rewrites only the second, on the
 * thumbs' range inputs, from the formatted text UI SDK wrote there: every
 * time UI SDK writes it again, and when the function changes.
 */
const useAriaValueText = (
  control: React.RefObject<HTMLDivElement | null>,
  getAriaValueText: SliderProps["getAriaValueText"],
) => {
  // What UI SDK last wrote on each input, and what this wrote over it.
  const formatted = useRef(new WeakMap<HTMLInputElement, string>());
  const written = useRef(new WeakMap<HTMLInputElement, string>());

  useLayoutEffect(() => {
    const root = control.current;
    if (!(root && getAriaValueText)) {
      return;
    }
    const apply = () => {
      const thumbs = root.querySelectorAll<HTMLElement>('[data-slot="slider-thumb"]');
      thumbs.forEach((thumb, index) => {
        const input = thumb.querySelector<HTMLInputElement>('input[type="range"]');
        if (!input) {
          return;
        }
        const current = input.getAttribute("aria-valuetext") ?? "";
        if (current !== written.current.get(input)) {
          formatted.current.set(input, current);
        }
        const text = getAriaValueText(
          formatted.current.get(input) ?? current,
          input.valueAsNumber,
          index,
        );
        written.current.set(input, text);
        if (current !== text) {
          input.setAttribute("aria-valuetext", text);
        }
      });
    };
    apply();
    const observer = new MutationObserver(apply);
    observer.observe(root, {
      attributeFilter: ["aria-valuetext", "value"],
      attributes: true,
      childList: true,
      subtree: true,
    });
    return () => observer.disconnect();
  }, [control, getAriaValueText]);
};

export const Slider = (props: SliderProps) => {
  const {
    "aria-label": ariaLabel,
    "aria-labelledby": ariaLabelledBy,
    children,
    className,
    controller: controllerProp,
    defaultValue,
    format,
    getAriaLabel,
    getAriaValueText,
    id,
    locale,
    max = 100,
    min = 0,
    minStepsBetweenThumbs,
    minStepsBetweenValues,
    onValueChange,
    onValueCommit,
    onValueCommitted,
    orientation = "horizontal",
    thumbAlignment = "edge",
    value,
    ...rest
  } = props;
  const generatedId = useId();
  const sliderId = id ?? generatedId;
  const [labelId, setLabelId] = useState<string>();
  const [ownController] = useState(createSliderController);
  const controller = controllerProp ?? ownController;
  const labelContext = useMemo(
    () => ({ focus: () => controller.focus(), setLabelId, sliderId }),
    [controller, sliderId],
  );
  const control = useRef<HTMLDivElement>(null);

  // One thumb per entry of an array, and one for a number or no value at all.
  const current = value ?? defaultValue;
  const thumbCount = Array.isArray(current) ? current.length : 1;

  useAriaValueText(control, getAriaValueText);

  return (
    <SliderLabelContext.Provider value={labelContext}>
      <SliderPrimitive
        aria-label={ariaLabel}
        aria-labelledby={ariaLabelledBy}
        className={cn(
          "group/slider flex flex-col gap-3 data-vertical:h-full data-horizontal:w-full",
          className,
        )}
        controller={controller}
        defaultValue={defaultValue as number | number[] | undefined}
        format={format}
        id={sliderId}
        locale={locale}
        max={max}
        min={min}
        minStepsBetweenThumbs={minStepsBetweenThumbs ?? minStepsBetweenValues}
        onValueChange={onValueChange}
        onValueCommit={onValueCommit ?? onValueCommitted}
        orientation={orientation}
        thumbAlignment={thumbAlignment}
        value={value as number | number[] | undefined}
        {...rest}
      >
        {children}
        <SliderControl
          className="data-vertical:min-h-40 relative flex w-full touch-none select-none items-center pointer-coarse:before:absolute data-vertical:h-full data-vertical:w-auto data-vertical:flex-col data-disabled:opacity-50 pointer-coarse:data-horizontal:before:inset-x-0 pointer-coarse:data-vertical:before:inset-x-[min(0px,calc((100%-2.75rem)/2))] pointer-coarse:data-horizontal:before:inset-y-[min(0px,calc((100%-2.75rem)/2))] pointer-coarse:data-vertical:before:inset-y-0"
          ref={control}
        >
          {/* The rail the skins and classes draw, with its fill clipped to it. */}
          <div
            className="bg-muted rounded-full data-horizontal:h-1 data-horizontal:w-full data-vertical:h-full data-vertical:w-1 relative grow select-none overflow-hidden"
            data-orientation={orientation}
            data-slot="slider-track"
          >
            <SliderIndicator
              className="bg-primary select-none data-horizontal:h-full data-vertical:w-full"
              render={<div data-slot="slider-range" />}
            />
          </div>
          {/* Where the thumbs move, and what a press is measured against: the
              whole rail, UI SDK's `edge` alignment keeping the thumbs inside
              it. Its own slot keeps classes meant for the rail off it. */}
          <SliderTrack className="absolute! inset-0" render={<div data-slot="slider-thumbs" />}>
            {Array.from({ length: thumbCount }, (_, index) => {
              const label = getAriaLabel?.(index) ?? ariaLabel;
              const key = `slider-thumb-${index}`;

              return (
                <SliderThumb
                  aria-label={label}
                  aria-labelledby={label ? undefined : (ariaLabelledBy ?? labelId)}
                  className="has-focus-visible:ring-3 border-ring ring-ring/50 relative size-3 rounded-full border bg-white transition-[color,box-shadow] after:absolute after:-inset-2 hover:ring-3 focus-visible:ring-3 focus-visible:outline-hidden active:ring-3 block shrink-0 select-none"
                  index={index}
                  key={key}
                />
              );
            })}
          </SliderTrack>
        </SliderControl>
      </SliderPrimitive>
    </SliderLabelContext.Provider>
  );
};

/**
 * Inside `Slider`, names its thumbs (a range's group too), and a press on it
 * focuses the first thumb. Outside it, a label: point its `htmlFor` at the
 * slider's `id`, or give it an `id` for the slider's `aria-labelledby`.
 */
export const SliderLabel = (props: React.ComponentProps<typeof Label>) => {
  const { className, htmlFor, id, onClick, ...rest } = props;
  const generatedId = useId();
  const labelId = id ?? generatedId;
  const slider = useContext(SliderLabelContext);
  const setLabelId = slider?.setLabelId;

  useLayoutEffect(() => {
    if (!setLabelId) {
      return;
    }
    setLabelId(labelId);
    return () => setLabelId((current) => (current === labelId ? undefined : current));
  }, [labelId, setLabelId]);

  return (
    <Label
      className={cn(
        "has-data-checked:bg-primary/5 has-data-checked:border-primary/30 dark:has-data-checked:border-primary/20 dark:has-data-checked:bg-primary/10 gap-2 leading-snug group-data-disabled/field:opacity-50 has-[>[data-slot=field]]:rounded-lg has-[>[data-slot=field]]:border has-[>[data-slot=field]]:not-has-[:disabled,[data-disabled]]:hover:bg-muted/50 has-[>[data-slot=field]]:has-[:focus-visible]:border-ring has-[>[data-slot=field]]:has-[:focus-visible]:ring-ring/50 has-[>[data-slot=field]]:has-[:focus-visible]:ring-3 *:data-[slot=field]:p-2.5 group/field-label w-fit",
        className,
      )}
      htmlFor={htmlFor ?? slider?.sliderId}
      id={labelId}
      // UI SDK's label leaves a press inside the control it names to that
      // control, and this one sits inside the slider.
      onClick={(event) => {
        onClick?.(event);
        if (slider && !htmlFor && !event.defaultPrevented) {
          slider.focus();
        }
      }}
      {...rest}
    />
  );
};

export const SliderValue = (
  props: Omit<React.ComponentProps<typeof SliderValuePrimitive>, "className" | "children"> & {
    className?: string;
    /** Replaces the formatted value, a range joined with an en dash. */
    children?: React.ReactNode;
  },
) => {
  const { className, ...rest } = props;

  return <SliderValuePrimitive className={cn("ms-auto tabular-nums", className)} {...rest} />;
};
