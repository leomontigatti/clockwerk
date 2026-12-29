import { createFileRoute, useNavigate } from "@tanstack/react-router";

import { TopBar } from "#/components/ui/top-bar.tsx";
import { stateNames } from "#/components/whatsapp-prototype/shared.tsx";
import type { State, VariantProps } from "#/components/whatsapp-prototype/shared.tsx";
import { Switcher, variantNames } from "#/components/whatsapp-prototype/switcher.tsx";
import type { Variant } from "#/components/whatsapp-prototype/switcher.tsx";
import { VariantA } from "#/components/whatsapp-prototype/variant-a.tsx";
import { VariantB } from "#/components/whatsapp-prototype/variant-b.tsx";
import { VariantC } from "#/components/whatsapp-prototype/variant-c.tsx";
import { useGrimstroke } from "#/hooks/use-grimstroke.ts";

interface Shown {
  variant?: Variant;
  estado?: State;
}

// PROTOTYPE, throwaway (issue #7): three variants of linking the number, on the real page.
// `?variant=A|B|C`, and `?estado=` for the made-up state each is seen in.
export const Route = createFileRoute("/_app/whatsapp/")({
  head: () => ({ meta: [{ title: "WhatsApp · clockwerk" }] }),
  validateSearch: (search: { variant?: unknown; estado?: unknown }): Shown => ({
    variant: variantNames.find((name) => name === search.variant),
    estado: stateNames.find((name) => name === search.estado),
  }),
  component: Whatsapp,
});

const views: Record<Variant, (props: VariantProps) => React.ReactNode> = {
  A: VariantA,
  B: VariantB,
  C: VariantC,
};

function Whatsapp() {
  const { variant = "A", estado = "riesgo" } = Route.useSearch();
  const { address } = useGrimstroke();
  const navigate = useNavigate({ from: "/whatsapp/" });
  const change = (to: Shown) =>
    void navigate({ search: (last) => ({ ...last, ...to }), replace: true });
  const View = views[variant];
  return (
    <>
      <TopBar title="WhatsApp" />
      <View
        key={variant}
        state={estado}
        go={(state) => change({ estado: state })}
        address={address}
      />
      <Switcher variant={variant} state={estado} change={change} />
    </>
  );
}
