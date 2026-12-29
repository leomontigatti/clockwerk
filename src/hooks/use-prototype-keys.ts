import { useEffect } from "react";

/** PROTOTYPE of issue #5: the arrows change variant, unless something on the page takes them. */
export function useArrowKeys(go: (step: number) => void) {
  useEffect(() => {
    const press = (event: KeyboardEvent) => {
      const { target } = event;
      const isTaken =
        target instanceof Element &&
        target.closest("input, textarea, select, [contenteditable], [role]") !== null;
      if (!isTaken && (event.key === "ArrowLeft" || event.key === "ArrowRight")) {
        go(event.key === "ArrowLeft" ? -1 : 1);
      }
    };
    // oxlint-disable-next-line ui/no-key-handler -- the prototype skill asks for it
    window.addEventListener("keydown", press);
    return () => window.removeEventListener("keydown", press);
  });
}
