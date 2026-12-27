import { type RenderProp, renderElement } from "@ui-sdk/react/primitive";
import type React from "react";
import { cn } from "#/lib/utils.ts";

/** Renders your own element in place of the part's, with its styles. */
type WithRender<T> = T & { render?: RenderProp };

export interface DataListProps extends WithRender<React.ComponentProps<"dl">> {
  /**
   * Layout of each item. The list itself is always stacked.
   * `horizontal` places label and value in a row.
   * `vertical` stacks label above value.
   *
   * @default "horizontal"
   */
  orientation?: "horizontal" | "vertical";
}

export const DataList = (props: DataListProps) => {
  const { orientation = "horizontal", className, render, ...rest } = props;

  return renderElement(
    "dl",
    {
      ...rest,
      className: cn("group/data-list", "flex flex-col gap-1", "text-sm", className),
      "data-orientation": orientation,
      "data-slot": "data-list",
    },
    render,
  );
};

export const DataListItem = (props: WithRender<React.ComponentProps<"div">>) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "div",
    {
      ...rest,
      className: cn(
        "flex gap-4 py-2",
        "group-data-[orientation=horizontal]/data-list:flex-row group-data-[orientation=horizontal]/data-list:items-center",
        "group-data-[orientation=vertical]/data-list:flex-col group-data-[orientation=vertical]/data-list:gap-1",
        className,
      ),
      "data-slot": "data-list-item",
    },
    render,
  );
};

export const DataListItemLabel = (props: WithRender<React.ComponentProps<"dt">>) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "dt",
    {
      ...rest,
      className: cn(
        "min-w-24 shrink-0",
        "font-medium text-muted-foreground",
        "group-data-[orientation=vertical]/data-list:min-w-0",
        className,
      ),
      "data-slot": "data-list-item-label",
    },
    render,
  );
};

export const DataListItemValue = (props: WithRender<React.ComponentProps<"dd">>) => {
  const { className, render, ...rest } = props;

  return renderElement(
    "dd",
    {
      ...rest,
      className: cn("flex-1", "text-foreground", className),
      "data-slot": "data-list-item-value",
    },
    render,
  );
};
