import { useEffect, useRef } from "react";

/** The form's ref: after a submit found what is `wrong`, the focus goes to the first field with a problem. */
export function useFocusFirstProblem(wrong: { readonly size: number }) {
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => {
    if (wrong.size > 0) {
      form.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus();
    }
  }, [wrong]);
  return form;
}
