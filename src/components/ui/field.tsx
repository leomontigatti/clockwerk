import { Field as FieldPart, FieldLabel as FieldLabelPart } from "@ui-sdk/react/field";
import type { ComponentProps } from "react";

/** A control with its label, which names it for a person, a screen reader and the assistant. */
export function Field(props: Omit<ComponentProps<typeof FieldPart>, "className">) {
  return <FieldPart className="flex w-full flex-col gap-2" {...props} />;
}

export function FieldLabel(props: Omit<ComponentProps<typeof FieldLabelPart>, "className">) {
  return (
    <FieldLabelPart
      className="data-disabled:opacity-50 w-fit text-sm leading-snug font-medium select-none"
      {...props}
    />
  );
}
