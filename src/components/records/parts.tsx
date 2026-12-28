import { Link } from "@tanstack/react-router";
import type { LinkProps } from "@tanstack/react-router";
import { Button as ButtonPart } from "@ui-sdk/react/button";
import { CircleAlertIcon, SearchIcon } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Alert, AlertTitle } from "#/components/ui/alert.tsx";
import { Button } from "#/components/ui/button.tsx";
import { Field } from "#/components/ui/field.tsx";
import type { FieldProps } from "#/components/ui/field.tsx";
import { IconTooltip } from "#/components/ui/icon-tooltip.tsx";
import { InputGroup, InputGroupAddon, InputGroupInput } from "#/components/ui/input-group.tsx";
import { Input } from "#/components/ui/input.tsx";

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
  <IconTooltip
    label={props.tooltip ?? props.label}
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
  </IconTooltip>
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

export function TextField(
  props: Pick<FieldProps, "hint" | "label" | "problem" | "warning"> & {
    value: string;
    onChange: (value: string) => void;
    required?: boolean;
    inputMode?: "numeric" | "tel" | "email";
    /** An example, where the label does not make the format obvious. */
    placeholder?: string;
  },
) {
  const { value, onChange, required = false, inputMode, placeholder, ...field } = props;
  return (
    <Field optional={!required} {...field}>
      <Input
        value={value}
        onValueChange={onChange}
        inputMode={inputMode}
        placeholder={placeholder}
      />
    </Field>
  );
}

/** What a form says when what it holds was not saved. */
export const NotSaved = () => (
  <Alert variant="destructive">
    <CircleAlertIcon aria-hidden />
    <AlertTitle>No pudimos guardar. Probá de nuevo.</AlertTitle>
  </Alert>
);
