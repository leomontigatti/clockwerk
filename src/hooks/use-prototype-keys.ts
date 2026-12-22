import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

type Variant = "A" | "B" | "C";
const around: Record<Variant, { ArrowLeft: Variant; ArrowRight: Variant }> = {
  A: { ArrowLeft: "C", ArrowRight: "B" },
  B: { ArrowLeft: "A", ArrowRight: "C" },
  C: { ArrowLeft: "B", ArrowRight: "A" },
};

/** PROTOTYPE: the arrow keys switch variant. */
export function useVariantKeys(search: {
  variant: Variant;
  estado: "unpaired" | "disconnected" | "connected";
  rol: "admin" | "staff";
}) {
  const navigate = useNavigate();
  useEffect(() => {
    function press({ key }: KeyboardEvent) {
      if (key === "ArrowLeft" || key === "ArrowRight") {
        const variant = around[search.variant][key];
        void navigate({ to: "/whatsapp", search: { ...search, variant }, replace: true });
      }
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [navigate, search]);
}
