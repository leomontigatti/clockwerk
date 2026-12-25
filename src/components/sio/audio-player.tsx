"use client";

import { type RenderProp, renderElement } from "@ui-sdk/react/primitive";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import type { SliderValueChangeDetails } from "@ui-sdk/react/slider";
import { TooltipShortcut } from "@ui-sdk/react/tooltip";
import {
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  RotateCwIcon,
  Volume1Icon,
  Volume2Icon,
  VolumeXIcon,
} from "lucide-react";
import type React from "react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { cn } from "#/lib/utils";
import { Button, type ButtonProps } from "#/components/sio/button.tsx";
import { Kbd } from "#/components/sio/kbd.tsx";
import { Slider, type SliderProps } from "#/components/sio/slider.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/sio/tooltip.tsx";

/*
 * An audio player with controls of your own: a native `<audio>` and a bar
 * of Buttons and Sliders wired to its events. Each button names itself in
 * a Tooltip with its shortcut; the shortcuts are UI SDK's, registered while
 * the player is on the page and heard while focus is inside it. Media
 * controls read left to right in any direction of text, as a tape does.
 * The structure is written here; the look (the gaps, the times' type, the
 * ranges' spacing) is the style's.
 */

/** What the controls show, read off the audio on each of its events. */
interface AudioPlayerMedia {
  currentTime: number;
  duration: number;
  muted: boolean;
  paused: boolean;
  volume: number;
}

/** Why the playback position moved, for `onCurrentTimeChange`. */
export type AudioPlayerTimeChangeReason = "playback" | "seek" | "load";

/** What `onCurrentTimeChange` receives after the position. */
export interface AudioPlayerTimeChangeDetails {
  /** The media event behind it; undefined for a seek the player made itself. */
  event?: Event;
  /** `playback` as it plays, `seek` when something moved it, `load` for a new source. */
  reason: AudioPlayerTimeChangeReason;
}

interface AudioPlayerContextValue extends AudioPlayerMedia {
  /** The `audio` inside the player, the one every control acts on. */
  audio: () => HTMLAudioElement | null | undefined;
  /** The audio element reports itself here as it loads and plays. */
  report: (media: AudioPlayerMedia, event?: Event) => void;
  seekBy: (seconds: number) => void;
  seekTo: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMuted: () => void;
  togglePaused: () => void;
  /** AudioPlayerElement hands its `audio` over here, and `null` as it goes. */
  wire: (audio: HTMLAudioElement | null) => void;
}

const AudioPlayerContext = createContext<AudioPlayerContextValue | null>(null);

/**
 * The player's state (`paused`, `muted`, `currentTime`, `duration`,
 * `volume`) and its actions, for a part of your own inside `AudioPlayer`,
 * such as a play button named in the page's language for each state.
 * @returns The player's state (`paused`, `muted`, `currentTime`, `duration`, `volume`) and the actions its buttons call: `togglePaused`, `toggleMuted`, `seekTo`, `seekBy` and `setVolume`.
 */
export const useAudioPlayer = (): AudioPlayerContextValue => {
  const context = useContext(AudioPlayerContext);

  if (!context) {
    throw new Error("AudioPlayer parts must be used within AudioPlayer");
  }

  return context;
};

const INITIAL: AudioPlayerMedia = {
  currentTime: 0,
  duration: 0,
  muted: false,
  paused: true,
  volume: 1,
};

const MEDIA_EVENTS = [
  "durationchange",
  "emptied",
  "ended",
  "loadedmetadata",
  "pause",
  "play",
  "seeking",
  "seeked",
  "timeupdate",
  "volumechange",
];

/** The reason a media event moves the position by. */
const reasonOf = (event?: Event): AudioPlayerTimeChangeReason => {
  if (event?.type === "timeupdate" || event?.type === "ended") {
    return "playback";
  }
  if (
    event?.type === "emptied" ||
    event?.type === "loadedmetadata" ||
    event?.type === "durationchange"
  ) {
    return "load";
  }
  return "seek";
};

const readMedia = (audio: HTMLAudioElement): AudioPlayerMedia => ({
  currentTime: audio.currentTime,
  duration: Number.isFinite(audio.duration) ? audio.duration : 0,
  muted: audio.muted,
  paused: audio.paused,
  volume: audio.volume,
});

const clamp = (value: number, max: number) => Math.min(max, Math.max(0, value));

/** `m:ss`, or `h:mm:ss` once the audio runs an hour. */
const formatTime = (seconds: number, long: boolean) => {
  const whole = Math.max(0, Math.floor(seconds));
  const s = String(whole % 60).padStart(2, "0");
  const m = Math.floor(whole / 60) % 60;
  const h = Math.floor(whole / 3600);

  return long ? `${h}:${String(m).padStart(2, "0")}:${s}` : `${m}:${s}`;
};

export interface AudioPlayerProps extends React.ComponentProps<"div"> {
  /**
   * The playback position in seconds. When it changes, the audio seeks to
   * it, so a transcript or a list of chapters can move the player.
   */
  currentTime?: number;
  /** Called with the position in seconds as the audio plays and seeks; `details.reason` says why. */
  onCurrentTimeChange?: (seconds: number, details: AudioPlayerTimeChangeDetails) => void;
  /** Renders your own element in place of the `div`, with the player's props. */
  render?: RenderProp;
}

/**
 * An audio player with controls of your own: a native `<audio>` and a
 * control bar of Buttons and Sliders wired to its events. With focus
 * anywhere inside, Space and K play and pause, the arrows seek 5 seconds
 * and change the volume, J and L seek 10, M mutes, Home and End jump to
 * the ends. It carries `data-playing` or `data-paused`, and `data-muted`.
 */
export const AudioPlayer = (props: AudioPlayerProps) => {
  const { children, className, currentTime, onCurrentTimeChange, ref, render, ...rest } = props;
  const root = useRef<HTMLDivElement>(null);
  const [media, setMedia] = useState<AudioPlayerMedia>(INITIAL);

  // The audio AudioPlayerElement wired up, else the first one inside.
  const wired = useRef<HTMLAudioElement>(null);
  const audio = () => wired.current ?? root.current?.querySelector("audio");

  const wire = (node: HTMLAudioElement | null) => {
    wired.current = node;
  };

  // The time last reported to `onCurrentTimeChange`. Not reported on mount:
  // a `currentTime` set before the audio loads would be overwritten with 0.
  const reported = useRef(INITIAL.currentTime);
  const changed = useRef(onCurrentTimeChange);
  useEffect(() => {
    changed.current = onCurrentTimeChange;
  }, [onCurrentTimeChange]);

  const report = (next: AudioPlayerMedia, event?: Event) => {
    setMedia(next);
    if (next.currentTime !== reported.current) {
      reported.current = next.currentTime;
      changed.current?.(next.currentTime, { event, reason: reasonOf(event) });
    }
  };

  const seekTo = (seconds: number) => {
    const node = audio();
    if (!node) {
      return;
    }
    node.currentTime = Number.isFinite(node.duration)
      ? clamp(seconds, node.duration)
      : Math.max(0, seconds);
    // The position reads back at once, so a dragged thumb doesn't wait for
    // the audio's own `seeking` to follow the pointer.
    report(readMedia(node));
  };

  // A new position from outside seeks; the one the audio just reported,
  // handed back, doesn't.
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new `currentTime` is the trigger; the helpers read the audio as it is then.
  useEffect(() => {
    if (currentTime !== undefined && currentTime !== reported.current) {
      seekTo(currentTime);
    }
  }, [currentTime]);

  const togglePaused = () => {
    const node = audio();
    if (node?.paused || node?.ended) {
      node.play().catch(() => undefined);
    } else {
      node?.pause();
    }
  };

  const seekBy = (seconds: number) => {
    seekTo((audio()?.currentTime ?? 0) + seconds);
  };

  const setVolume = (volume: number) => {
    const node = audio();
    if (node) {
      node.volume = clamp(volume, 1);
      node.muted = node.volume === 0;
    }
  };

  const toggleMuted = () => {
    const node = audio();
    if (node) {
      node.muted = !node.muted;
      if (!node.muted && node.volume === 0) {
        node.volume = 0.5;
      }
    }
  };

  // UI SDK's shortcuts, heard while focus is inside this player: another
  // player on the page has its own. `layer` keeps them running in a dialog.
  const inside = () => !!root.current?.contains(document.activeElement);
  // Space belongs to a focused button or range; elsewhere in the player it plays.
  const onMedia = () => inside() && !document.activeElement?.closest("button, input");
  const keys = { layer: root, when: inside };
  const held = { ...keys, repeat: true };
  useShortcut("k", togglePaused, { ...keys, description: "Play or pause" });
  useShortcut("space", togglePaused, { ...keys, when: onMedia });
  useShortcut("j", () => seekBy(-10), held);
  useShortcut("l", () => seekBy(10), held);
  useShortcut("left", () => seekBy(-5), held);
  useShortcut("right", () => seekBy(5), held);
  useShortcut("up", () => setVolume(media.volume + 0.05), held);
  useShortcut("down", () => setVolume(media.volume - 0.05), held);
  useShortcut("home", () => seekTo(0), keys);
  // Until the audio's length is known, there is no end to go to.
  useShortcut(
    "end",
    () => {
      if (media.duration) {
        seekTo(media.duration);
      }
    },
    keys,
  );
  useShortcut("m", toggleMuted, { ...keys, description: "Mute or unmute" });

  const setRef = (node: HTMLDivElement | null) => {
    root.current = node;
    if (typeof ref === "function") {
      return ref(node);
    }
    if (ref) {
      ref.current = node;
    }
  };

  return (
    <AudioPlayerContext.Provider
      value={{
        audio,
        currentTime: media.currentTime,
        duration: media.duration,
        muted: media.muted,
        paused: media.paused,
        report,
        seekBy,
        seekTo,
        setVolume,
        toggleMuted,
        togglePaused,
        volume: media.volume,
        wire,
      }}
    >
      {renderElement(
        "div",
        {
          ...rest,
          children,
          className: cn("text-foreground flex w-full min-w-0 flex-col", className),
          "data-muted": media.muted || media.volume === 0 ? "" : undefined,
          "data-paused": media.paused ? "" : undefined,
          "data-playing": media.paused ? undefined : "",
          "data-slot": "audio-player",
          ref: setRef,
        },
        render,
      )}
    </AudioPlayerContext.Provider>
  );
};

/** Audio as the AI SDK's `generateSpeech` returns it (`result.audio`). */
export interface AudioPlayerData {
  /** The audio file, base64-encoded. */
  base64: string;
  /** Its type, such as `audio/mpeg` or `audio/wav`. */
  mediaType: string;
}

export interface AudioPlayerElementProps extends Omit<React.ComponentProps<"audio">, "src"> {
  /** Generated speech to play, turned into a `data:` URL; or give `src`. */
  data?: AudioPlayerData;
  /** Plays it again from the start when it ends. */
  loop?: boolean;
  /** Starts it without sound. */
  muted?: boolean;
  /**
   * How much to load before it plays: `none` waits for a press, `metadata`
   * loads its length, `auto` may load it all.
   *
   * @default "metadata"
   */
  preload?: "" | "none" | "metadata" | "auto";
  /** The audio's URL; or give `data`. */
  src?: string;
}

/**
 * The `<audio>`, without the browser's controls: give it a `src`, or the
 * AI SDK's speech as `data`. It reports itself to the player as it loads,
 * so it can arrive after the player does.
 */
export const AudioPlayerElement = (props: AudioPlayerElementProps) => {
  const { className, data, src, ...rest } = props;
  const { audio: findAudio, report, wire } = useAudioPlayer();
  const element = useRef<HTMLAudioElement>(null);

  // The audio's own events keep the controls in step, whoever changed it.
  // A `ref` passed in reaches the `audio` in place of `element`, and the
  // audio is then found the way the controls find it.
  // biome-ignore lint/correctness/useExhaustiveDependencies: wired once per element; `report` reads the player's latest callback.
  useEffect(() => {
    const audio = element.current ?? findAudio();
    if (!audio) {
      return;
    }
    wire(audio);
    const sync = (event?: Event) => report(readMedia(audio), event);
    sync();
    for (const name of MEDIA_EVENTS) {
      audio.addEventListener(name, sync);
    }
    return () => {
      for (const name of MEDIA_EVENTS) {
        audio.removeEventListener(name, sync);
      }
      wire(null);
      report(INITIAL);
    };
  }, []);

  return (
    <audio
      className={className}
      data-slot="audio-player-element"
      preload="metadata"
      ref={element}
      src={data ? `data:${data.mediaType};base64,${data.base64}` : src}
      {...rest}
    />
  );
};

export interface AudioPlayerControlBarProps extends React.ComponentProps<"div"> {
  /** Renders your own element in place of the `div`, with the bar's props. */
  render?: RenderProp;
}

/**
 * The row of controls, a group named Audio controls. It stays left to
 * right in right-to-left text: media controls follow the tape, not the
 * reading direction.
 */
export const AudioPlayerControlBar = (props: AudioPlayerControlBarProps) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "div",
    {
      "aria-label": "Controles del audio",
      dir: "ltr",
      role: "group",
      ...rest,
      className: cn("gap-1 flex min-w-0 items-center", className),
      "data-slot": "audio-player-control-bar",
    },
    render,
  );
};

interface ControlProps extends Omit<ButtonProps, "children"> {
  /** The icon. */
  children?: React.ReactNode;
  /** The part's name, kept on the button over the Button's own. */
  "data-slot": string;
  /** The name a screen reader hears, shown in the tooltip. */
  label: string;
  /** The key that does the same, shown in the tooltip, like `"k"`. */
  shortcut?: string;
}

/**
 * A Button named by its Tooltip, which shows the name and the key that does
 * the same: the tooltip names the icon (UI SDK's `type="label"`), so a
 * screen reader hears the name once, and `aria-keyshortcuts` the key.
 */
const Control = (props: ControlProps) => {
  const { children, className, "data-slot": slot, label, shortcut, ...rest } = props;

  return (
    <Tooltip shortcut={shortcut} type="label">
      <TooltipTrigger
        render={
          <Button
            className={cn("shrink-0", className)}
            render={<button data-slot={slot} type="button" />}
            size="icon"
            {...rest}
          />
        }
      >
        {children}
      </TooltipTrigger>
      <TooltipContent>
        {label}
        {shortcut ? <TooltipShortcut render={<Kbd />} /> : null}
      </TooltipContent>
    </Tooltip>
  );
};

type ClickEvent = Parameters<NonNullable<ButtonProps["onClick"]>>[0];
type ClickDetails = Parameters<NonNullable<ButtonProps["onClick"]>>[1];

export interface AudioPlayerPlayButtonProps extends Omit<ButtonProps, "children"> {
  /**
   * The name, in place of Play and Pause, which follow the audio. Read
   * `paused` from `useAudioPlayer` to name each state yourself.
   */
  "aria-label"?: string;
  /**
   * The look.
   *
   * @default "outline"
   */
  variant?: ButtonProps["variant"];
}

/** Plays and pauses, named Play or Pause by what a press does now. */
export const AudioPlayerPlayButton = (props: AudioPlayerPlayButtonProps) => {
  const { "aria-label": ariaLabel, onClick, variant = "outline", ...rest } = props;
  const { paused, togglePaused } = useAudioPlayer();

  return (
    <Control
      data-slot="audio-player-play-button"
      label={ariaLabel ?? (paused ? "Reproducir" : "Pausar")}
      onClick={(event: ClickEvent, details: ClickDetails) => {
        onClick?.(event, details);
        togglePaused();
      }}
      shortcut="k"
      variant={variant}
      {...rest}
    >
      {paused ? (
        <PlayIcon aria-hidden="true" className="fill-current" />
      ) : (
        <PauseIcon aria-hidden="true" className="fill-current" />
      )}
    </Control>
  );
};

export interface AudioPlayerSeekButtonProps extends Omit<ButtonProps, "children"> {
  /** The name, in place of Back or Forward and the seconds. */
  "aria-label"?: string;
  /**
   * How far a press seeks, in seconds.
   *
   * @default 10
   */
  seekOffset?: number;
  /**
   * The look.
   *
   * @default "outline"
   */
  variant?: ButtonProps["variant"];
}

/** The key that seeks as far, for the tooltip, when one does. */
const seekKey = (seconds: number) => {
  if (seconds === 10) {
    return "j";
  }
  return seconds === 5 ? "left" : undefined;
};

export type AudioPlayerSeekBackwardButtonProps = AudioPlayerSeekButtonProps;

/** Seeks back `seekOffset` seconds. Media controls keep their direction in right-to-left text, as a tape's do. */
export const AudioPlayerSeekBackwardButton = (props: AudioPlayerSeekBackwardButtonProps) => {
  const { "aria-label": ariaLabel, onClick, seekOffset = 10, variant = "outline", ...rest } = props;
  const { seekBy } = useAudioPlayer();

  return (
    <Control
      data-slot="audio-player-seek-backward-button"
      label={ariaLabel ?? `Back ${seekOffset} seconds`}
      onClick={(event: ClickEvent, details: ClickDetails) => {
        onClick?.(event, details);
        seekBy(-seekOffset);
      }}
      shortcut={seekKey(seekOffset)}
      variant={variant}
      {...rest}
    >
      <RotateCcwIcon aria-hidden="true" />
    </Control>
  );
};

export type AudioPlayerSeekForwardButtonProps = AudioPlayerSeekButtonProps;

/** Seeks forward `seekOffset` seconds. */
export const AudioPlayerSeekForwardButton = (props: AudioPlayerSeekForwardButtonProps) => {
  const { "aria-label": ariaLabel, onClick, seekOffset = 10, variant = "outline", ...rest } = props;
  const { seekBy } = useAudioPlayer();
  const key = seekKey(seekOffset);

  return (
    <Control
      data-slot="audio-player-seek-forward-button"
      label={ariaLabel ?? `Forward ${seekOffset} seconds`}
      onClick={(event: ClickEvent, details: ClickDetails) => {
        onClick?.(event, details);
        seekBy(seekOffset);
      }}
      shortcut={key === "j" ? "l" : key && "right"}
      variant={variant}
      {...rest}
    >
      <RotateCwIcon aria-hidden="true" />
    </Control>
  );
};

export interface AudioPlayerMuteButtonProps extends Omit<ButtonProps, "children"> {
  /**
   * The name, in place of Mute and Unmute, which follow the audio. Read
   * `muted` from `useAudioPlayer` to name each state yourself.
   */
  "aria-label"?: string;
  /**
   * The look.
   *
   * @default "ghost"
   */
  variant?: ButtonProps["variant"];
}

/** Mutes and unmutes; its icon follows the volume. */
export const AudioPlayerMuteButton = (props: AudioPlayerMuteButtonProps) => {
  const { "aria-label": ariaLabel, onClick, variant = "ghost", ...rest } = props;
  const { muted, toggleMuted, volume } = useAudioPlayer();
  const silent = muted || volume === 0;

  return (
    <Control
      data-slot="audio-player-mute-button"
      label={ariaLabel ?? (silent ? "Unmute" : "Mute")}
      onClick={(event: ClickEvent, details: ClickDetails) => {
        onClick?.(event, details);
        toggleMuted();
      }}
      shortcut="m"
      variant={variant}
      {...rest}
    >
      {silent ? <VolumeXIcon aria-hidden="true" /> : null}
      {!silent && volume < 0.5 ? <Volume1Icon aria-hidden="true" /> : null}
      {!silent && volume >= 0.5 ? <Volume2Icon aria-hidden="true" /> : null}
    </Control>
  );
};

export interface AudioPlayerTimeDisplayProps extends React.ComponentProps<"span"> {
  /**
   * Counts down the time left instead of up.
   *
   * @default false
   */
  remaining?: boolean;
  /** Renders your own element in place of the `span`. */
  render?: RenderProp;
  /**
   * Shows the duration after the time, `0:42 / 3:12`.
   *
   * @default false
   */
  showDuration?: boolean;
}

const timeLabel = (
  media: Pick<AudioPlayerMedia, "currentTime" | "duration">,
  remaining: boolean,
  showDuration: boolean,
) => {
  const long = media.duration >= 3600;
  const left = media.duration
    ? `-${formatTime(media.duration - media.currentTime, long)}`
    : "--:--";
  const time = remaining ? left : formatTime(media.currentTime, long);

  // Before the audio's metadata loads (`preload="none"`), its length is unknown.
  const total = media.duration ? formatTime(media.duration, long) : "--:--";

  return showDuration ? `${time} / ${total}` : time;
};

/** The time played, or with `remaining` the time left. */
export const AudioPlayerTimeDisplay = (props: AudioPlayerTimeDisplayProps) => {
  const { className, remaining = false, render, showDuration = false, ...rest } = props;
  const { currentTime, duration } = useAudioPlayer();

  return renderElement(
    "span",
    {
      children: timeLabel({ currentTime, duration }, remaining, showDuration),
      dir: "ltr",
      ...rest,
      className: cn("px-1 text-xs text-muted-foreground shrink-0 tabular-nums", className),
      "data-slot": "audio-player-time-display",
    },
    render,
  );
};

export interface AudioPlayerDurationDisplayProps extends React.ComponentProps<"span"> {
  /** Renders your own element in place of the `span`. */
  render?: RenderProp;
}

/** The audio's length: `--:--` until its metadata loads. */
export const AudioPlayerDurationDisplay = (props: AudioPlayerDurationDisplayProps) => {
  const { className, render, ...rest } = props;
  const { duration } = useAudioPlayer();

  return renderElement(
    "span",
    {
      children: duration ? formatTime(duration, duration >= 3600) : "--:--",
      dir: "ltr",
      ...rest,
      className: cn("px-1 text-xs text-muted-foreground shrink-0 tabular-nums", className),
      "data-slot": "audio-player-duration-display",
    },
    render,
  );
};

export interface AudioPlayerRangeProps extends Omit<
  SliderProps,
  "defaultValue" | "max" | "min" | "onValueChange" | "step" | "value"
> {
  /** Runs as the range moves the audio, after the player has. */
  onValueChange?: (value: number, details: SliderValueChangeDetails) => void;
}

/** Arrow keys on the seek bar move this far, as from the player's buttons. */
const SEEK_STEP = 5;

/**
 * The seek bar, a Slider named Seek that reads its value as a time, such
 * as "0:04 of 0:12". Its arrows seek 5 seconds, Page Up and Page Down 10;
 * it's disabled until the audio's length is known. It reads left to right
 * in any direction of text, as media controls do.
 */
export const AudioPlayerTimeRange = (props: AudioPlayerRangeProps) => {
  const { className, onValueChange, ...rest } = props;
  const { currentTime, duration, seekBy, seekTo } = useAudioPlayer();
  const long = duration >= 3600;

  const change = (value: number, details: SliderValueChangeDetails) => {
    const key = details.event instanceof KeyboardEvent && details.event;
    // An arrow's step is a hundredth of a second: seek as the buttons do.
    if (key && key.key.startsWith("Arrow") && !key.shiftKey) {
      details.cancel();
      seekBy(value < currentTime ? -SEEK_STEP : SEEK_STEP);
    } else {
      seekTo(value);
    }
    onValueChange?.(value, details);
  };

  return (
    <Slider
      aria-label="Posición"
      className={cn(
        "px-1.5 **:data-[slot=slider-thumb]:border-primary **:data-[slot=slider-thumb]:bg-background **:data-[slot=slider-track]:bg-input min-w-0 flex-1 justify-center self-stretch",
        className,
      )}
      dir="ltr"
      disabled={!duration}
      format={(value) => `${formatTime(value, long)} de ${formatTime(duration, long)}`}
      largeStep={10}
      max={duration || 1}
      min={0}
      onValueChange={(value, details) =>
        change(typeof value === "number" ? value : (value[0] ?? 0), details)
      }
      render={<div data-slot="audio-player-time-range" />}
      step={0.01}
      value={Math.min(currentTime, duration || 1)}
      {...rest}
    />
  );
};

/** The volume, a Slider named Volume in steps of 5%. */
export const AudioPlayerVolumeRange = (props: AudioPlayerRangeProps) => {
  const { className, onValueChange, ...rest } = props;
  const { muted, setVolume, volume } = useAudioPlayer();

  return (
    <Slider
      aria-label="Volume"
      className={cn(
        "px-1.5 **:data-[slot=slider-thumb]:border-primary **:data-[slot=slider-thumb]:bg-background **:data-[slot=slider-track]:bg-input shrink-0 justify-center self-stretch data-horizontal:w-20",
        className,
      )}
      dir="ltr"
      format={{ style: "percent" }}
      max={1}
      min={0}
      onValueChange={(value, details) => {
        const level = typeof value === "number" ? value : (value[0] ?? 0);
        setVolume(level);
        onValueChange?.(level, details);
      }}
      render={<div data-slot="audio-player-volume-range" />}
      step={0.05}
      value={muted ? 0 : volume}
      {...rest}
    />
  );
};
