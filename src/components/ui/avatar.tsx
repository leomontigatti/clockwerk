"use client";

import {
  AvatarFallback as AvatarFallbackPrimitive,
  AvatarImage as AvatarImagePrimitive,
  Avatar as AvatarPrimitive,
} from "@ui-sdk/react/avatar";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * UI SDK's avatar: the image shows once it has loaded, the fallback until
 * then or if it fails, and the root reports the image's status
 * (`onLoadingStatusChange`, `data-loading-status`). A style draws the
 * circle, the fallback's fill, the badge and a group's count; the layout
 * and the hairline over the image are written here.
 */

/** shadcn/ui's shape: a class string and plain children, around UI SDK's part props. */
type WithClassName<T> = Omit<T, "className" | "children"> & {
  className?: string;
  children?: React.ReactNode;
};

export type AvatarProps = WithClassName<React.ComponentProps<typeof AvatarPrimitive>> & {
  /** @default "default" */
  size?: "default" | "sm" | "lg";
};

export const Avatar = (props: AvatarProps) => {
  const { className, size = "default", ...rest } = props;

  return (
    <AvatarPrimitive
      className={cn(
        "size-8 rounded-full after:rounded-full data-[size=lg]:size-10 data-[size=sm]:size-6 group/avatar relative flex shrink-0 select-none after:absolute after:inset-0 after:border after:border-border after:mix-blend-darken dark:after:mix-blend-lighten",
        className,
      )}
      data-size={size}
      {...rest}
    />
  );
};

export const AvatarImage = (
  props: WithClassName<React.ComponentProps<typeof AvatarImagePrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    // Until it loads, UI SDK keeps the image in the page, out of sight and
    // out of the layout, so the fallback fills the circle.
    <AvatarImagePrimitive
      className={cn("rounded-full aspect-square size-full object-cover", className)}
      {...rest}
    />
  );
};

export const AvatarFallback = (
  props: WithClassName<React.ComponentProps<typeof AvatarFallbackPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <AvatarFallbackPrimitive
      className={cn(
        "bg-muted text-muted-foreground rounded-full flex size-full items-center justify-center text-sm group-data-[size=sm]/avatar:text-xs",
        className,
      )}
      {...rest}
    />
  );
};

export const AvatarBadge = (props: React.ComponentProps<"span">) => {
  const { className, ...rest } = props;

  return (
    <span
      className={cn(
        "bg-primary text-primary-foreground ring-background absolute inset-e-0 bottom-0 z-10 inline-flex select-none items-center justify-center rounded-full bg-blend-color ring-2",
        "group-data-[size=sm]/avatar:size-2 group-data-[size=sm]/avatar:[&>svg]:hidden",
        "group-data-[size=default]/avatar:size-2.5 group-data-[size=default]/avatar:[&>svg]:size-2",
        "group-data-[size=lg]/avatar:size-3 group-data-[size=lg]/avatar:[&>svg]:size-2",
        className,
      )}
      data-slot="avatar-badge"
      {...rest}
    />
  );
};

export const AvatarGroup = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "group/avatar-group flex -space-x-2 *:data-[slot=avatar]:ring-2 *:data-[slot=avatar]:ring-background",
        className,
      )}
      data-slot="avatar-group"
      {...rest}
    />
  );
};

export const AvatarGroupCount = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "bg-muted text-muted-foreground size-8 rounded-full text-sm group-has-data-[size=lg]/avatar-group:size-10 group-has-data-[size=sm]/avatar-group:size-6 [&>svg]:size-4 group-has-data-[size=lg]/avatar-group:[&>svg]:size-5 group-has-data-[size=sm]/avatar-group:[&>svg]:size-3 relative flex shrink-0 items-center justify-center ring-2 ring-background",
        className,
      )}
      data-slot="avatar-group-count"
      {...rest}
    />
  );
};
