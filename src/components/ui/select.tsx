import {
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  Select as SelectPart,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { CheckIcon, ChevronDownIcon } from "lucide-react";

import { controlClass } from "#/components/ui/input.tsx";
import { popupClass, popupItemClass } from "#/components/ui/popup.ts";

/** One of a few options, inside a `Field` that names it; `name` submits its value with the form. */
export function Select(props: {
  name: string;
  options: { value: string; label: string }[];
  defaultValue?: string;
}) {
  return (
    <SelectPart name={props.name} defaultValue={props.defaultValue} items={props.options}>
      <SelectTrigger
        className={`${controlClass} flex items-center justify-between gap-1.5 pr-2 pl-2.5 text-left`}
      >
        <SelectValue className="truncate" />
        <ChevronDownIcon aria-hidden className="text-muted-foreground size-4 shrink-0" />
      </SelectTrigger>
      <SelectContent className={`${popupClass} w-(--anchor-width)`}>
        {props.options.map((option) => (
          <SelectItem key={option.value} value={option.value} className={popupItemClass}>
            {option.label}
            <SelectItemIndicator className="ml-auto">
              <CheckIcon aria-hidden />
            </SelectItemIndicator>
          </SelectItem>
        ))}
      </SelectContent>
    </SelectPart>
  );
}
