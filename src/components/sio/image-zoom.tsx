"use client";

import { animateIn, type ChangeDetails } from "@ui-sdk/core";
import {
  createDialogController,
  DialogClose,
  DialogContent,
  type DialogOpenChangeReason,
  Dialog as DialogPrimitive,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Minimize2Icon } from "lucide-react";
import React from "react";
import { cn } from "#/lib/utils";
import { buttonVariants } from "#/components/sio/button.tsx";

/*
 * A click on the image opens UI SDK's dialog, where a copy of the image grows
 * from its place to the middle of the window and shrinks back as it closes.
 * The dialog renders where it's written and keeps the page's focus, Escape
 * and scroll lock; the open view is laid out in CSS, so a resize needs no
 * listener. A style draws the backdrop, the close button and the ring on the
 * button laid over the image for the keyboard.
 */

/** Why the view opened or closed: the dialog's reasons, and `scroll` for a turn of the wheel. */
export type ImageZoomOpenChangeReason = DialogOpenChangeReason | "scroll";

export interface ImageZoomProps extends Omit<React.ComponentProps<"img">, "children"> {
  /**
   * Your own image. The zoom finds the first `img`, `svg`, `[role="img"]`
   * or `[data-zoom]` inside it. Without it, it renders an `img` with the
   * other props.
   *
   * @default undefined
   */
  children?: React.ReactNode;
  /**
   * Names the button that closes the view.
   *
   * @default "Minimize image"
   */
  closeLabel?: string;
  /**
   * Whether it starts open, when `open` isn't set.
   *
   * @default false
   */
  defaultOpen?: boolean;
  /**
   * Turns zooming off.
   *
   * @default false
   */
  disabled?: boolean;
  /**
   * Whether Escape, a turn of the wheel and a swipe close the view. A press
   * on it and its close button always do.
   *
   * @default true
   */
  dismissible?: boolean;
  /**
   * Runs when the view should open or close, with why, like
   * `trigger-press`, `escape-key` or `scroll`.
   *
   * @default undefined
   */
  onOpenChange?: (open: boolean, details: ChangeDetails<ImageZoomOpenChangeReason>) => void;
  /**
   * Runs once the view has finished opening or closing.
   *
   * @default undefined
   */
  onOpenChangeComplete?: (open: boolean) => void;
  /**
   * Whether the view is open. Set it to control it.
   *
   * @default undefined
   */
  open?: boolean;
  /**
   * Names the button over the image, followed by the image's alt text.
   *
   * @default "Expand image"
   */
  triggerLabel?: string;
  /**
   * A larger image to show once the view has opened, like a `src` at full
   * size. Its other props go to the zoomed `img`.
   *
   * @default undefined
   */
  zoomInProps?: React.ComponentProps<"img">;
  /**
   * The space left around the zoomed image, in pixels.
   *
   * @default 20
   */
  zoomMargin?: number;
}

const IMAGE_QUERY = ["img", "svg", '[role="img"]', "[data-zoom]"]
  .map((selector) => `${selector}:not([aria-hidden="true"])`)
  .join(",");

const SVG_SRC = /\.svg$/i;

/** A swipe this far, in pixels, closes the view. */
const SWIPE_DISTANCE = 10;

/** Where the image sits in the wrapper, for the zoom button laid over it. */
interface Ghost {
  borderRadius: string;
  height: number;
  left: number;
  top: number;
  width: number;
}

const sameGhost = (a: Ghost | null, b: Ghost) =>
  a !== null &&
  a.top === b.top &&
  a.left === b.left &&
  a.width === b.width &&
  a.height === b.height &&
  a.borderRadius === b.borderRadius;

const isImg = (el: Element): el is HTMLImageElement => el.tagName === "IMG";

const imageSource = (el: Element) => (isImg(el) ? el.currentSrc || el.src : undefined);

const imageLabel = (el: Element) => {
  if (isImg(el)) {
    return el.alt;
  }

  return el.getAttribute("aria-label") ?? el.querySelector(":scope > title")?.textContent ?? "";
};

/**
 * Whether the image may grow past its natural size: it's vector, or there's a
 * larger image to show.
 */
const isScalable = (target: Element, zoomImg: React.ComponentProps<"img"> | undefined) => {
  const src = imageSource(target);

  return (
    !isImg(target) ||
    (typeof zoomImg?.src === "string" && zoomImg.src !== "") ||
    (src !== undefined && (src.startsWith("data:image/svg+xml") || SVG_SRC.test(src)))
  );
};

/** The zoomed box's shape: its ratio, and the widest it may grow. */
interface Frame {
  /** The most it grows, in pixels: its natural size, unless it's scalable. */
  cap: number;
  /** Width over height, as the image shows on the page. */
  ratio: number;
}

const frameOf = (target: Element, scalable: boolean): Frame => {
  const rect = target.getBoundingClientRect();
  const ratio = rect.width > 0 && rect.height > 0 ? rect.width / rect.height : 1;
  if (scalable || !isImg(target) || target.naturalWidth === 0) {
    return { cap: Number.POSITIVE_INFINITY, ratio };
  }
  const { naturalWidth, naturalHeight } = target;

  return {
    cap: naturalWidth > naturalHeight ? naturalWidth : naturalHeight * ratio,
    ratio,
  };
};

/**
 * The open box, in CSS: the window less the margin on every side, at the
 * image's ratio, no wider than its cap, in the middle of the dialog.
 */
const boxStyle = ({ cap, ratio }: Frame, margin: number) => {
  const width = `calc(100cqw - ${margin * 2}px)`;
  const height = `calc(100cqh - ${margin * 2}px)`;
  const capped = Number.isFinite(cap);

  return {
    height: `min(${width} / ${ratio}, ${height}${capped ? `, ${cap / ratio}px` : ""})`,
    width: `min(${width}, ${height} * ${ratio}${capped ? `, ${cap}px` : ""})`,
  };
};

/**
 * The transform that lays the open box over the image on the page. `box` is
 * the open box without its transform; while it isn't laid out yet, as the
 * view opens, it's worked out from the window, as the CSS lays it out.
 */
const fromTransform = (
  target: Element,
  frame: Frame,
  margin: number,
  box?: { height: number; left: number; top: number; width: number },
) => {
  const rect = target.getBoundingClientRect();
  let open = box;
  if (!open) {
    const root = target.ownerDocument.documentElement;
    const viewWidth = root.clientWidth;
    const viewHeight = root.clientHeight;
    const width = Math.min(
      viewWidth - margin * 2,
      (viewHeight - margin * 2) * frame.ratio,
      frame.cap,
    );
    const height = width / frame.ratio;
    open = {
      height,
      left: (viewWidth - width) / 2,
      top: (viewHeight - height) / 2,
      width,
    };
  }
  if (!(open.width > 0)) {
    return "none";
  }
  const x = rect.left + rect.width / 2 - (open.left + open.width / 2);
  const y = rect.top + rect.height / 2 - (open.top + open.height / 2);

  return `translate(${x}px, ${y}px) scale(${rect.width / open.width})`;
};

/** The open box without its transform, from its layout. */
const layoutBox = (el: HTMLElement) => {
  const parent = (el.offsetParent ?? el.ownerDocument.body).getBoundingClientRect();

  return {
    height: el.offsetHeight,
    left: parent.left + el.offsetLeft,
    top: parent.top + el.offsetTop,
    width: el.offsetWidth,
  };
};

/** Renames the ids in a copy of an SVG, and what points at them, so the page keeps unique ids. */
const renameSvgIds = (svg: Element, suffix: string) => {
  const ids = new Map<string, string>();
  for (const el of [svg, ...svg.querySelectorAll("[id]")]) {
    if (el.id) {
      ids.set(el.id, `${el.id}${suffix}`);
      el.id = `${el.id}${suffix}`;
    }
  }
  if (ids.size === 0) {
    return;
  }
  const point = (value: string) =>
    value.replace(
      /url\(\s*['"]?#([^'")\s]+)['"]?\s*\)|^#(.+)$/g,
      (match: string, inUrl?: string, bare?: string) => {
        const id = ids.get(inUrl ?? bare ?? "");
        if (!id) {
          return match;
        }
        return inUrl ? `url(#${id})` : `#${id}`;
      },
    );
  for (const el of svg.querySelectorAll("*")) {
    for (const attr of [...el.attributes]) {
      const next = point(attr.value);
      if (next !== attr.value) {
        el.setAttribute(attr.name, next);
      }
    }
    if (el.tagName.toLowerCase() === "style" && el.textContent) {
      let css = el.textContent;
      for (const [from, to] of ids) {
        css = css.replaceAll(`#${from}`, `#${to}`);
      }
      el.textContent = css;
    }
  }
};

/** Loads the larger image as the view opens; true once it can take over. */
const useZoomImgLoaded = (zoomImg: React.ComponentProps<"img"> | undefined) => {
  const [loaded, setLoaded] = React.useState(false);
  const src = typeof zoomImg?.src === "string" ? zoomImg.src : "";
  const sizes = zoomImg?.sizes;
  const srcSet = zoomImg?.srcSet;
  const crossOrigin = zoomImg?.crossOrigin;

  React.useEffect(() => {
    setLoaded(false);
    if (!src) {
      return;
    }
    let live = true;
    const img = new Image();
    img.sizes = sizes ?? "";
    img.srcset = srcSet ?? "";
    if (crossOrigin !== undefined) {
      img.crossOrigin = crossOrigin === "" ? "anonymous" : crossOrigin;
    }
    img.src = src;
    void img
      .decode()
      .catch(() => undefined)
      .then(() => {
        if (live && img.complete && img.naturalWidth > 0) {
          setLoaded(true);
        }
      });

    return () => {
      live = false;
    };
  }, [src, sizes, srcSet, crossOrigin]);

  return loaded;
};

interface StageProps {
  alt: string;
  closeLabel: string;
  margin: number;
  /** Whether the view is open; false while it animates out. */
  open: boolean;
  target: Element;
  zoomImg?: React.ComponentProps<"img">;
}

const zoomedClassName =
  "absolute inset-0 m-auto max-w-none cursor-zoom-out [transition:transform_300ms_ease] data-starting-style:[transform:var(--image-zoom-from)] group-data-ending-style/image-zoom:[transform:var(--image-zoom-from)] motion-reduce:[transition:none]";

/**
 * What the open dialog shows: the backdrop, the copy of the image, which
 * moves from the image's place to the middle of the window and back, and
 * the close button.
 */
const Stage = (props: StageProps) => {
  const { alt, closeLabel, margin, open, target, zoomImg } = props;
  const [frame] = React.useState(() => frameOf(target, isScalable(target, zoomImg)));
  const [settled, setSettled] = React.useState(false);
  const zoomImgLoaded = useZoomImgLoaded(zoomImg);
  const node = React.useRef<HTMLElement | null>(null);
  const host = React.useRef<HTMLSpanElement>(null);
  const overlay = React.useRef<HTMLSpanElement>(null);
  const opened = React.useRef(false);

  // Where the image is on the page, as it opens and again as it closes, so
  // it returns to wherever the image is now.
  React.useLayoutEffect(() => {
    const el = node.current;
    if (!el) {
      return;
    }
    const box = opened.current ? layoutBox(el) : undefined;
    opened.current = true;
    el.style.setProperty("--image-zoom-from", fromTransform(target, frame, margin, box));
  }, [open, target, frame, margin]);

  // Their own starting style rather than the dialog's: the dialog's starts
  // after the copy has been laid out at its end, which would play the zoom
  // backwards.
  React.useLayoutEffect(() => {
    const stops = [
      overlay.current && animateIn(overlay.current),
      node.current && animateIn(node.current, () => setSettled(true)),
    ];
    return () => {
      for (const stop of stops) {
        stop?.();
      }
    };
  }, []);

  const copy = !isImg(target);

  React.useLayoutEffect(() => {
    const el = host.current;
    if (!(copy && el)) {
      return;
    }
    const clone = target.cloneNode(true) as HTMLElement | SVGElement;
    renameSvgIds(clone, "-zoom");
    clone.removeAttribute("tabindex");
    Object.assign(clone.style, {
      display: "block",
      height: "100%",
      margin: "0",
      maxHeight: "none",
      maxWidth: "none",
      width: "100%",
    });
    el.replaceChildren(clone);
  }, [copy, target]);

  const style = boxStyle(frame, margin);
  let zoomed: React.ReactNode;

  if (copy) {
    zoomed = (
      <span
        className={zoomedClassName}
        data-slot="image-zoom-image"
        ref={(el) => {
          host.current = el;
          node.current = el;
        }}
        style={style}
      />
    );
  } else {
    const img = target;
    const { objectFit, objectPosition } = getComputedStyle(img);
    zoomed = (
      <img
        alt={alt}
        crossOrigin={img.crossOrigin ?? undefined}
        sizes={img.sizes || undefined}
        src={imageSource(img)}
        srcSet={img.srcset || undefined}
        {...(open && settled && zoomImgLoaded ? zoomImg : undefined)}
        className={zoomedClassName}
        data-slot="image-zoom-image"
        ref={node as React.RefObject<HTMLImageElement | null>}
        style={{ ...style, objectFit, objectPosition } as React.CSSProperties}
      />
    );
  }

  return (
    <>
      <span
        aria-hidden="true"
        className="bg-background absolute inset-0 [transition:opacity_300ms_ease] data-starting-style:opacity-0 group-data-ending-style/image-zoom:opacity-0 motion-reduce:[transition:none]"
        data-slot="image-zoom-overlay"
        ref={overlay}
      />
      {zoomed}
      <DialogClose
        aria-label={closeLabel}
        className={cn(
          buttonVariants({ size: "icon-sm", variant: "ghost" }),
          "opacity-0 focus-visible:opacity-100 absolute end-4 top-4",
        )}
      >
        <Minimize2Icon aria-hidden="true" />
      </DialogClose>
    </>
  );
};

/** Finds the image among the children, and where it sits, as both change. */
const useTrackedImage = (
  content: React.RefObject<HTMLElement | null>,
  wrap: React.RefObject<HTMLElement | null>,
) => {
  const [target, setTarget] = React.useState<Element | null>(null);
  const [loaded, setLoaded] = React.useState(false);
  const [ghost, setGhost] = React.useState<Ghost | null>(null);

  const measureGhost = React.useEffectEvent(() => {
    const box = wrap.current;
    if (!(box && target)) {
      return;
    }
    const outer = box.getBoundingClientRect();
    const rect = target.getBoundingClientRect();
    const next = {
      borderRadius: getComputedStyle(target).borderRadius,
      height: rect.height,
      left: rect.left - outer.left,
      top: rect.top - outer.top,
      width: rect.width,
    };
    setGhost((current) => (sameGhost(current, next) ? current : next));
  });

  React.useLayoutEffect(() => {
    const el = content.current;
    if (!el) {
      return;
    }
    const find = () =>
      setTarget((current) => {
        const next = el.querySelector(IMAGE_QUERY);
        return current === next ? current : next;
      });
    find();
    const observer = new MutationObserver(() => {
      find();
      measureGhost();
    });
    observer.observe(el, { attributes: true, childList: true, subtree: true });

    return () => observer.disconnect();
  }, [content]);

  React.useLayoutEffect(() => {
    if (!target) {
      setGhost(null);
      return;
    }
    measureGhost();
    const resizes = new ResizeObserver(() => measureGhost());
    resizes.observe(target);
    if (wrap.current) {
      resizes.observe(wrap.current);
    }
    if (!isImg(target)) {
      return () => resizes.disconnect();
    }
    const onLoad = () => setLoaded(target.naturalWidth > 0);
    onLoad();
    target.addEventListener("load", onLoad);

    return () => {
      resizes.disconnect();
      target.removeEventListener("load", onLoad);
    };
  }, [target, wrap]);

  const hasImage =
    target !== null &&
    (loaded || !isImg(target)) &&
    ghost !== null &&
    ghost.width > 0 &&
    ghost.height > 0;

  return { ghost, hasImage, target };
};

const pageZoomed = () => (window.visualViewport?.scale ?? 1) > 1;

/**
 * An image that opens larger over the page on click, on UI SDK's dialog.
 * Without children it renders the `img` itself.
 */
export const ImageZoom = (props: ImageZoomProps) => {
  const {
    alt = "",
    children,
    className,
    closeLabel = "Minimize image",
    defaultOpen,
    disabled = false,
    dismissible = true,
    height,
    onOpenChange,
    onOpenChangeComplete,
    open,
    triggerLabel = "Expand image",
    width,
    zoomInProps,
    zoomMargin = 20,
    ...rest
  } = props;
  const src = typeof rest.src === "string" ? rest.src : undefined;
  // `zoomImg` only for a separate zoom image: with a source of its own, the
  // image fills the window, so the same file would be blown up past its
  // natural size.
  const zoomImg = zoomInProps === undefined ? undefined : { src, ...zoomInProps };
  const [controller] = React.useState(createDialogController);
  const wrap = React.useRef<HTMLSpanElement>(null);
  const content = React.useRef<HTMLSpanElement>(null);
  const settled = React.useRef(false);
  const swipe = React.useRef<number | undefined>(undefined);
  const { ghost, hasImage, target } = useTrackedImage(content, wrap);
  // Opened with a click on the image, focus goes to the view itself, and back
  // to the zoom button without its ring: Chrome would show one on both after
  // the click, which focused nothing.
  const [byPointer, setByPointer] = React.useState(false);

  const request = (next: boolean, reason: ImageZoomOpenChangeReason, event: Event) => {
    if (disabled || (next && !hasImage)) {
      return;
    }
    // `scroll` isn't one of the dialog's own reasons; it passes through.
    controller.setOpen(next, {
      event,
      reason: reason as DialogOpenChangeReason,
    });
  };

  // The image takes the click, so its context menu and dragging stay the image's.
  const onContentClick = (event: React.MouseEvent<HTMLElement>) => {
    if (target?.contains(event.target as Node)) {
      setByPointer(true);
      request(true, "trigger-press", event.nativeEvent);
    }
  };

  // A press on the backdrop or the image closes it; one on its button
  // closes it as its own.
  const onStageClick = (event: React.MouseEvent<HTMLElement>) => {
    const from = event.target as Element;
    if (!from.closest("button")) {
      request(false, "close-press", event.nativeEvent);
    }
  };

  // Scrolling closes the open view once it has settled, unless the page is
  // zoomed in, where the wheel pans it.
  const onWheel = (event: React.WheelEvent<HTMLElement>) => {
    if (dismissible && settled.current && !(event.ctrlKey || pageZoomed())) {
      request(false, "scroll", event.nativeEvent);
    }
  };

  // A short swipe up or down closes it, unless it's a pinch or the page is
  // zoomed in.
  const onTouchStart = (event: React.TouchEvent<HTMLElement>) => {
    swipe.current = event.touches.length > 1 ? undefined : event.changedTouches[0]?.screenY;
  };
  const onTouchMove = (event: React.TouchEvent<HTMLElement>) => {
    const y = event.changedTouches[0]?.screenY;
    if (
      dismissible &&
      swipe.current !== undefined &&
      y !== undefined &&
      Math.abs(y - swipe.current) > SWIPE_DISTANCE &&
      !pageZoomed()
    ) {
      swipe.current = undefined;
      request(false, "swipe", event.nativeEvent);
    }
  };
  const onTouchEnd = () => {
    swipe.current = undefined;
  };

  const label = target ? imageLabel(target) : "";

  return (
    <DialogPrimitive
      controller={controller}
      defaultOpen={defaultOpen}
      dismissible={dismissible}
      onOpenChange={(next, details) => {
        if (next) {
          settled.current = false;
          if (details.source === "keyboard") {
            setByPointer(false);
          }
        }
        onOpenChange?.(next, details);
      }}
      onOpenChangeComplete={(next) => {
        settled.current = next;
        onOpenChangeComplete?.(next);
      }}
      open={open}
    >
      <span
        // The image hides while the dialog shows its copy.
        className="relative block w-full [&:has(>[data-image-zoom-dialog])>[data-slot=image-zoom-content]]:invisible"
        data-slot="image-zoom"
        ref={wrap}
      >
        {/* biome-ignore lint/a11y/noStaticElementInteractions: the image's click; the keyboard has the trigger. */}
        {/* biome-ignore lint/a11y/useKeyWithClickEvents: the trigger over the image takes the keyboard. */}
        <span
          className="[&[data-found]_:is(img,svg,[role=img],[data-zoom])]:cursor-zoom-in"
          data-found={hasImage && !disabled ? "" : undefined}
          data-slot="image-zoom-content"
          onClick={onContentClick}
          ref={content}
        >
          {children ?? (
            <img
              alt={alt}
              className={cn("h-auto w-full", className)}
              height={height}
              width={width}
              {...rest}
            />
          )}
        </span>
        {hasImage ? (
          // Laid over the image for the keyboard; the image takes the pointer.
          <DialogTrigger
            aria-label={label ? `${triggerLabel}: ${label}` : triggerLabel}
            className="outline-none focus-visible:not-data-pointer:ring-3 focus-visible:not-data-pointer:ring-ring/50 pointer-events-none absolute"
            data-pointer={byPointer ? "" : undefined}
            disabled={disabled}
            onBlur={() => setByPointer(false)}
            style={ghost ?? undefined}
          />
        ) : null}
        <DialogContent
          aria-label={label || triggerLabel}
          className="group/image-zoom fixed inset-0 z-50 size-full max-h-none max-w-none overflow-hidden outline-none [container-type:size]"
          data-image-zoom-dialog=""
          initialFocus={byPointer ? "content" : "auto"}
          onClick={onStageClick}
          onTouchCancel={onTouchEnd}
          onTouchEnd={onTouchEnd}
          onTouchMove={onTouchMove}
          onTouchStart={onTouchStart}
          onWheel={onWheel}
          // Phrasing content inside a span, so the image can sit in a paragraph.
          render={<span />}
        >
          {(state) =>
            target ? (
              <Stage
                alt={label}
                closeLabel={closeLabel}
                margin={zoomMargin}
                open={state.open}
                target={target}
                zoomImg={zoomImg}
              />
            ) : null
          }
        </DialogContent>
      </span>
    </DialogPrimitive>
  );
};
