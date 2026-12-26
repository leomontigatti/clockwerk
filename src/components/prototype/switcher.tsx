import { useNavigate, useSearch } from "@tanstack/react-router";
import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";

import { Button } from "#/components/ui/button.tsx";
import { useVariantKeys } from "#/hooks/use-prototype-keys.ts";

const names = {
  A: "Páginas propias y ficha al costado",
  B: "Todo se hace al lado del chat",
  C: "Tira bajo el chat y hojas encima",
};
const variants = ["A", "B", "C"] as const;

export type Variant = (typeof variants)[number];

export const useVariant = (): Variant => useSearch({ from: "/_app" }).variant ?? "A";

/** PROTOTYPE: goes from one variant to the next, on whichever screen is open. */
export function PrototypeSwitcher() {
  const variant = useVariant();
  const navigate = useNavigate();
  const step = (by: 1 | -1) => {
    const next = variants[(variants.indexOf(variant) + by + variants.length) % variants.length];
    void navigate({ to: ".", search: (last) => ({ ...last, variant: next }), replace: true });
  };
  useVariantKeys(step);
  return (
    import.meta.env.DEV && (
      <div className="bg-foreground text-background fixed bottom-3 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1 text-xs whitespace-nowrap shadow-lg">
        <Button variant="ghost" size="icon" aria-label="Variante anterior" onClick={() => step(-1)}>
          <ChevronLeftIcon aria-hidden />
        </Button>
        <span className="font-medium">
          {variant} <span className="max-md:hidden">({names[variant]})</span>
        </span>
        <Button variant="ghost" size="icon" aria-label="Variante siguiente" onClick={() => step(1)}>
          <ChevronRightIcon aria-hidden />
        </Button>
      </div>
    )
  );
}
