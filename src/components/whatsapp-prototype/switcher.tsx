import { ArrowLeftIcon, ArrowRightIcon } from "lucide-react";

import { Button } from "#/components/ui/button.tsx";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "#/components/ui/dropdown-menu.tsx";

import { stateNames, states } from "./shared.tsx";
import type { State } from "./shared.tsx";

export const variants = { A: "Dos tarjetas", B: "Lista de pasos", C: "Diálogo" } as const;
export type Variant = keyof typeof variants;
export const variantNames = Object.keys(variants).filter(
  (name): name is Variant => name in variants,
);

/** PROTOTYPE: changes the variant and the made-up state, both kept in the URL. */
export function Switcher(props: {
  variant: Variant;
  state: State;
  change: (to: { variant?: Variant; estado?: State }) => void;
}) {
  const { variant, state, change } = props;
  const step = (by: number) =>
    change({
      variant: variantNames[(variantNames.indexOf(variant) + by + 3) % 3],
    });
  if (!import.meta.env.DEV) {
    return null;
  }
  return (
    <div className="bg-primary text-primary-foreground fixed bottom-4 left-1/2 z-50 flex max-w-[calc(100vw-1rem)] -translate-x-1/2 items-center gap-1 rounded-full p-1.5 text-sm shadow-lg">
      <Button size="icon-sm" aria-label="Variante anterior" onClick={() => step(-1)}>
        <ArrowLeftIcon aria-hidden />
      </Button>
      <span className="text-center font-medium whitespace-nowrap">
        {variant} ({variants[variant]})
      </span>
      <Button size="icon-sm" aria-label="Variante siguiente" onClick={() => step(1)}>
        <ArrowRightIcon aria-hidden />
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger render={<Button variant="secondary" className="rounded-full" />}>
          {states[state]}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {stateNames.map((name) => (
            <DropdownMenuItem key={name} onClick={() => change({ estado: name })}>
              {states[name]}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
