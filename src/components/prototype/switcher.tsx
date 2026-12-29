// PROTOTYPE of issue #5: which variant shows, by the bar or the left and right arrows.
import { useNavigate, useSearch } from "@tanstack/react-router";
import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "#/components/ui/button.tsx";
import { useArrowKeys } from "#/hooks/use-prototype-keys.ts";

export const variants = ["A", "B", "C"] as const;
type Variant = (typeof variants)[number];

interface VariantSearch {
  variant?: Variant;
}

export function readVariant(search: { variant?: unknown }): VariantSearch {
  return { variant: variants.find((one) => one === search.variant) };
}

export const useVariant = (): Variant => readVariant(useSearch({ strict: false })).variant ?? "A";

export function PrototypeSwitcher(props: { names: Record<Variant, string>; children?: ReactNode }) {
  const variant = useVariant();
  const navigate = useNavigate();
  const go = (step: number) =>
    void navigate({
      to: ".",
      search: { variant: variants.at((variants.indexOf(variant) + step) % variants.length) },
      replace: true,
    });
  useArrowKeys(go);
  return (
    import.meta.env.DEV && (
      <div className="bg-primary text-primary-foreground fixed bottom-4 left-1/2 z-40 flex -translate-x-1/2 items-center gap-2 rounded-full px-2 py-1 text-sm shadow-lg">
        <Button size="icon-sm" aria-label="Variante anterior" onClick={() => go(-1)}>
          <ArrowLeftIcon aria-hidden />
        </Button>
        <span className="whitespace-nowrap">
          {variant} ({props.names[variant]})
        </span>
        <Button size="icon-sm" aria-label="Variante siguiente" onClick={() => go(1)}>
          <ArrowRightIcon aria-hidden />
        </Button>
        {props.children}
      </div>
    )
  );
}
