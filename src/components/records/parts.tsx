import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { Button as ButtonPart } from "@ui-sdk/react/button";
import { CircleAlertIcon, SearchIcon, TriangleAlertIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Alert, AlertTitle } from "#/components/ui/alert.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Field, FieldDescription, FieldError, FieldLabel } from "#/components/ui/field.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "#/components/ui/input-group.tsx";
import { Input } from "#/components/ui/input.tsx";
import { Tooltip, TooltipContent, TooltipTrigger } from "#/components/ui/tooltip.tsx";

// The small parts the records' screens and forms share.

/** A button that shows only an icon: its tooltip says what it does. */
export const IconButton = (props: {
  icon: LucideIcon;
  label: string;
  /** When the label, for a screen reader, says more than the eye needs. */
  tooltip?: string;
  disabled?: boolean;
  /** Red, for what takes something away. */
  destructive?: boolean;
  onClick: () => void;
}) => (
  <Tooltip>
    <TooltipTrigger
      render={
        <Button
          variant={props.destructive ? "destructive" : "ghost"}
          size="icon-sm"
          aria-label={props.label}
          disabled={props.disabled}
          onClick={props.onClick}
        />
      }
    >
      <props.icon aria-hidden />
    </TooltipTrigger>
    <TooltipContent>{props.tooltip ?? props.label}</TooltipContent>
  </Tooltip>
);

/** A record's name, which opens it. */
export const RecordLink = (props: LinkProps & { children: ReactNode }) => {
  const { children, ...to } = props;
  return (
    <ButtonPart
      render={<Link {...to} />}
      className="text-start font-medium underline-offset-4 hover:underline"
    >
      {children}
    </ButtonPart>
  );
};

/** What is known, or in muted text that it is not. */
export const orMissing = (text: string | null, missing: string) =>
  text ?? <span className="text-muted-foreground">{missing}</span>;

export function SearchBox(props: {
  label: string;
  placeholder: string;
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <InputGroup>
      <InputGroupInput
        aria-label={props.label}
        placeholder={props.placeholder}
        value={props.value}
        onValueChange={props.onChange}
      />
      <InputGroupAddon>
        <SearchIcon aria-hidden />
      </InputGroupAddon>
    </InputGroup>
  );
}

export const Optional = () => <span className="text-muted-foreground font-normal">(opcional)</span>;

export function TextField(props: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  inputMode?: "numeric" | "tel" | "email";
  /** Said under it, whatever it holds. */
  hint?: ReactNode;
  /** Why it cannot be saved as it is. */
  problem?: string;
}) {
  return (
    <Field invalid={props.problem !== undefined}>
      <FieldLabel>
        {props.label}
        {!props.required && <Optional />}
      </FieldLabel>
      <Input value={props.value} onValueChange={props.onChange} inputMode={props.inputMode} />
      {props.problem && <FieldError>{props.problem}</FieldError>}
      {props.hint && <FieldDescription>{props.hint}</FieldDescription>}
    </Field>
  );
}

/** Something to look at twice, which does not stop a form. */
export const Warning = ({ children }: { children: ReactNode }) => (
  <span className="text-warning-foreground flex items-start gap-1">
    <TriangleAlertIcon aria-hidden className="mt-0.5 size-3.5 shrink-0" />
    <span>{children}</span>
  </span>
);

/** What a form says when what it holds was not saved. */
export const NotSaved = () => (
  <Alert variant="destructive">
    <CircleAlertIcon aria-hidden />
    <AlertTitle>No pudimos guardar. Probá de nuevo.</AlertTitle>
  </Alert>
);
