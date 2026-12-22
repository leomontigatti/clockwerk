import {
  PasswordInputControl,
  PasswordInput as PasswordInputPart,
  PasswordInputToggle,
} from "@ui-sdk/react/password-input";
import { EyeIcon, EyeOffIcon } from "lucide-react";
import type { ComponentProps } from "react";

import { controlClass } from "#/components/ui/input.tsx";

/** A password, hidden as typed until the eye at its end shows it. */
export function PasswordInput(
  props: Omit<ComponentProps<typeof PasswordInputPart>, "className" | "children">,
) {
  return (
    <PasswordInputPart className="relative flex items-center" {...props}>
      <PasswordInputControl className={`${controlClass} py-1 pr-9 pl-2.5`} />
      <PasswordInputToggle
        aria-label="Mostrar contraseña"
        className="text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:ring-ring/50 absolute right-1 flex size-6 items-center justify-center rounded-md outline-none focus-visible:ring-3 [&_svg]:size-3.5"
      >
        {(state) => (state.visible ? <EyeOffIcon aria-hidden /> : <EyeIcon aria-hidden />)}
      </PasswordInputToggle>
    </PasswordInputPart>
  );
}
