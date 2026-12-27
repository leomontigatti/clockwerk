import {
  AlertDialogBackdrop as AlertDialogBackdropPrimitive,
  AlertDialogClose as AlertDialogClosePrimitive,
  AlertDialogContent as AlertDialogContentPrimitive,
  AlertDialogDescription as AlertDialogDescriptionPrimitive,
  AlertDialog as AlertDialogPrimitive,
  AlertDialogTitle as AlertDialogTitlePrimitive,
  AlertDialogTrigger as AlertDialogTriggerPrimitive,
} from "@ui-sdk/react/alert-dialog";
import type React from "react";
import { cn } from "#/lib/utils.ts";
import { Button, type ButtonProps } from "#/components/ui/button.tsx";

/** shadcn/ui's shape: a class string and plain children, around UI SDK's part props. */
type WithClassName<T> = Omit<T, "className" | "children"> & {
  className?: string;
  children?: React.ReactNode;
};

type CloseProps = React.ComponentProps<typeof AlertDialogClosePrimitive>;

export const AlertDialog = AlertDialogPrimitive;

export const AlertDialogTrigger = AlertDialogTriggerPrimitive;

/**
 * Kept for the other bases' markup. UI SDK shows the backdrop and content in
 * the browser's top layer from where they're written, so they keep that
 * place's direction, theme and style, and there's nothing to portal.
 */
export const AlertDialogPortal = (props: { children?: React.ReactNode }) => <>{props.children}</>;

/** The dim behind it; pressing it does nothing. */
export const AlertDialogOverlay = (
  props: WithClassName<React.ComponentProps<typeof AlertDialogBackdropPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <AlertDialogBackdropPrimitive
      className={cn(
        "data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 bg-black/10 duration-100 supports-backdrop-filter:backdrop-blur-xs fixed inset-0 isolate z-50",
        className,
      )}
      {...rest}
    />
  );
};

interface AlertDialogContentProps extends WithClassName<
  React.ComponentProps<typeof AlertDialogContentPrimitive>
> {
  /** `sm`: narrower, centered, its two buttons side by side. */
  size?: "default" | "sm";
}

/**
 * The alert dialog, over its backdrop, with the `alertdialog` role. UI SDK
 * traps focus in it, starting on its first button (the least destructive:
 * Cancel), closes it on Escape but not on a press outside, and returns
 * focus to what opened it.
 */
export const AlertDialogContent = (props: AlertDialogContentProps) => {
  const { className, size = "default", ...rest } = props;

  return (
    <>
      <AlertDialogOverlay />
      <AlertDialogContentPrimitive
        className={cn(
          "data-open:animate-in data-closed:animate-out data-closed:fade-out-0 data-open:fade-in-0 data-closed:zoom-out-95 data-open:zoom-in-95 bg-popover text-popover-foreground ring-foreground/10 gap-4 rounded-xl p-4 ring-1 duration-100 data-[size=default]:max-w-xs data-[size=sm]:max-w-xs data-[size=default]:sm:max-w-sm group/alert-dialog-content fixed top-1/2 left-1/2 z-50 grid max-h-[calc(100dvh-2rem)] w-full -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain outline-none",
          className,
        )}
        data-size={size}
        {...rest}
      />
    </>
  );
};

interface AlertDialogHeaderProps extends React.ComponentProps<"div"> {
  /**
   * The description of the alert dialog
   */
  description?: string;
  /**
   * The title of the alert dialog
   */
  title?: string;
}

export const AlertDialogHeader = (props: AlertDialogHeaderProps) => {
  const { className, title, description, children, ...rest } = props;

  return (
    <div
      className={cn(
        "grid grid-rows-[auto_1fr] place-items-center gap-1.5 text-center has-data-[slot=alert-dialog-media]:grid-rows-[auto_auto_1fr] has-data-[slot=alert-dialog-media]:gap-x-4 sm:group-data-[size=default]/alert-dialog-content:place-items-start sm:group-data-[size=default]/alert-dialog-content:text-start sm:group-data-[size=default]/alert-dialog-content:has-data-[slot=alert-dialog-media]:grid-rows-[auto_1fr]",
        className,
      )}
      data-slot="alert-dialog-header"
      {...rest}
    >
      {title ? <AlertDialogTitle>{title}</AlertDialogTitle> : null}
      {description ? <AlertDialogDescription>{description}</AlertDialogDescription> : null}
      {!title && typeof children === "string" ? (
        <AlertDialogTitle>{children}</AlertDialogTitle>
      ) : (
        children
      )}
    </div>
  );
};

export const AlertDialogFooter = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "bg-muted/50 -mx-4 -mb-4 rounded-b-xl border-t p-4 flex flex-col-reverse gap-2 group-data-[size=sm]/alert-dialog-content:grid group-data-[size=sm]/alert-dialog-content:grid-cols-2 sm:flex-row sm:justify-end",
        className,
      )}
      data-slot="alert-dialog-footer"
      {...rest}
    />
  );
};

/** An icon beside the title (above it at `sm`), like a warning sign. */
export const AlertDialogMedia = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "bg-muted mb-2 inline-flex size-10 items-center justify-center rounded-md sm:group-data-[size=default]/alert-dialog-content:row-span-2 *:[svg:not([class*='size-'])]:size-6",
        className,
      )}
      data-slot="alert-dialog-media"
      {...rest}
    />
  );
};

export const AlertDialogTitle = (
  props: WithClassName<React.ComponentProps<typeof AlertDialogTitlePrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <AlertDialogTitlePrimitive
      className={cn(
        "text-base font-medium sm:group-data-[size=default]/alert-dialog-content:group-has-data-[slot=alert-dialog-media]/alert-dialog-content:col-start-2 font-heading",
        className,
      )}
      {...rest}
    />
  );
};

export const AlertDialogDescription = (
  props: WithClassName<React.ComponentProps<typeof AlertDialogDescriptionPrimitive>>,
) => {
  const { className, ...rest } = props;

  return (
    <AlertDialogDescriptionPrimitive
      className={cn(
        "text-muted-foreground *:[a]:hover:text-foreground text-sm text-balance md:text-pretty *:[a]:underline *:[a]:underline-offset-3",
        className,
      )}
      {...rest}
    />
  );
};

type AlertDialogActionProps = Omit<ButtonProps, "value"> &
  Pick<CloseProps, "action" | "value"> & {
    /**
     * Whether pressing it closes the alert dialog, after `onClick`, as
     * Cancel does: `event.preventDefault()` there keeps it open, and an
     * `action` returning a Promise keeps it open, the button pending, until
     * the Promise settles. `false` makes it a plain button, for a confirm
     * that stays open, busy, until its handler closes it.
     *
     * @default true
     */
    closeOnClick?: boolean;
  };

/** The button that answers it, like Delete. */
export const AlertDialogAction = (props: AlertDialogActionProps) => {
  const { className, action, value, closeOnClick = true, ...rest } = props;

  if (!closeOnClick) {
    return (
      <Button
        className={cn("cn-alert-dialog-action", className)}
        data-slot="alert-dialog-action"
        {...rest}
      />
    );
  }

  return (
    <AlertDialogClosePrimitive
      action={action}
      className={cn("cn-alert-dialog-action", className)}
      render={<Button {...rest} />}
      value={value}
    />
  );
};

/** The button that dismisses it, where focus starts. */
export const AlertDialogCancel = (
  props: WithClassName<CloseProps> & Pick<ButtonProps, "variant" | "size">,
) => {
  const { className, variant = "outline", size = "default", ...rest } = props;

  return (
    <AlertDialogClosePrimitive
      className={cn("cn-alert-dialog-cancel", className)}
      render={<Button size={size} variant={variant} />}
      {...rest}
    />
  );
};
