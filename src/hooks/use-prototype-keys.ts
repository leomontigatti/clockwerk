import { useEffect } from "react";

/** PROTOTYPE: the arrow keys switch variant, except while typing. */
export function useVariantKeys(go: (step: 1 | -1) => void) {
  useEffect(() => {
    function press({ key, target }: KeyboardEvent) {
      const isTyping =
        target instanceof HTMLElement &&
        target.closest("input, textarea, [role=radio], [role=combobox]") !== null;
      if (!isTyping && (key === "ArrowLeft" || key === "ArrowRight")) {
        go(key === "ArrowLeft" ? -1 : 1);
      }
    }
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  }, [go]);
}
