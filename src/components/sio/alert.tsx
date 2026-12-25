import { cva, type VariantProps } from "class-variance-authority";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/*
 * A message in the page's flow, announced when it appears (`role="alert"`;
 * pass `role="status"` for one that shouldn't interrupt). An icon as its
 * first child sits beside the title and description; an `AlertAction` sits
 * at its end. Each tone is mirana's: its tint, its text and a coloured icon.
 */
export const alertVariants = cva(
  "grid gap-0.5 rounded-lg border px-2.5 py-2 text-start text-sm has-data-[slot=alert-action]:relative has-data-[slot=alert-action]:pe-18 has-[>svg]:grid-cols-[auto_1fr] has-[>svg]:gap-x-2 *:[svg]:row-span-2 *:[svg]:translate-y-0.5 *:[svg:not([class*='size-'])]:size-4 group/alert relative w-full",
  {
    defaultVariants: {
      variant: "default",
    },
    variants: {
      variant: {
        default: "bg-card text-card-foreground",
        destructive:
          "border-destructive/15 bg-destructive/10 text-destructive-foreground dark:border-destructive/25 dark:bg-destructive/15 *:data-[slot=alert-description]:text-current/80 [&_svg]:text-destructive",
        info: "border-info/15 bg-info/10 text-info-foreground dark:border-info/25 dark:bg-info/15 *:data-[slot=alert-description]:text-current/80 [&_svg]:text-info",
        success:
          "border-success/15 bg-success/10 text-success-foreground dark:border-success/25 dark:bg-success/15 *:data-[slot=alert-description]:text-current/80 [&_svg]:text-success",
        warning:
          "border-warning/15 bg-warning/10 text-warning-foreground dark:border-warning/25 dark:bg-warning/15 *:data-[slot=alert-description]:text-current/80 [&_svg]:text-warning",
      },
    },
  },
);

type Variants = VariantProps<typeof alertVariants>;

export interface AlertProps extends React.ComponentProps<"div"> {
  variant?: Exclude<Variants["variant"], null>;
}

export const Alert = (props: AlertProps) => {
  const { variant = "default", className, role = "alert", ...rest } = props;

  return (
    <div
      className={cn(alertVariants({ variant }), className)}
      data-slot="alert"
      data-variant={variant}
      role={role}
      {...rest}
    />
  );
};

export const AlertTitle = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className,
      )}
      data-slot="alert-title"
      {...rest}
    />
  );
};

export const AlertDescription = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div
      className={cn(
        "text-muted-foreground text-sm text-balance md:text-pretty [&_p:not(:last-child)]:mb-4 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className,
      )}
      data-slot="alert-description"
      {...rest}
    />
  );
};

export const AlertAction = (props: React.ComponentProps<"div">) => {
  const { className, ...rest } = props;

  return (
    <div className={cn("absolute top-2 end-2", className)} data-slot="alert-action" {...rest} />
  );
};
