import { useState } from "react";
import type { FormEvent, ReactNode } from "react";

import { roleLabels } from "#/lib/access.ts";
import type { Role } from "#/lib/access.ts";
import { errorClass, log } from "#/lib/log.ts";
import { signInWithPassword } from "#/lib/password-sign-in.ts";
import { startNewSession } from "#/lib/session-change.ts";
import { signInAsDevMember } from "#/server/sign-in.functions.ts";

const failed = "No pudimos iniciar sesión. Probá de nuevo.";

const refusals = {
  missingCredentials: "Ingresá tu correo y tu contraseña.",
  wrongCredentials: "El correo o la contraseña no son correctos.",
  throttled: "Demasiados intentos. Esperá un minuto y probá de nuevo.",
};

/**
 * One attempt at a time: `attempt` answers with the copy of its refusal, or null
 * once signed in, which loads the app afresh at `returnTo`.
 */
function useSignIn(returnTo: string) {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);

  async function submit(attempt: () => Promise<string | null>) {
    setPending(true);
    setError(null);
    try {
      const refusal = await attempt();
      if (refusal === null) {
        // Still pending: the form stays closed until the new page replaces it.
        startNewSession(returnTo);
        return;
      }
      setError(refusal);
    } catch (thrown) {
      log.error("sign-in", "a sign-in threw", { error: errorClass(thrown) });
      setError(failed);
    }
    setPending(false);
  }

  return { error, pending, submit };
}

function SignInForm(props: {
  error: string | null;
  pending: boolean;
  onSubmit: (form: FormData) => void;
  children: ReactNode;
}) {
  return (
    <form
      method="post"
      className="flex flex-col gap-4 text-sm"
      noValidate
      onSubmit={(event: FormEvent<HTMLFormElement>) => {
        event.preventDefault();
        props.onSubmit(new FormData(event.currentTarget));
      }}
    >
      {props.error && (
        <p role="alert" className="text-destructive">
          {props.error}
        </p>
      )}
      {props.children}
      <button
        type="submit"
        disabled={props.pending}
        className="bg-primary text-primary-foreground h-8 rounded-lg px-3 font-medium disabled:opacity-50"
      >
        Ingresar
      </button>
    </form>
  );
}

const control = "border-input bg-background h-8 rounded-lg border px-2.5";

function textOf(form: FormData, name: string) {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
}

/** Email and password, with Better Auth (`src/lib/password-sign-in.ts`). */
export function PasswordSignIn(props: { returnTo: string }) {
  const { error, pending, submit } = useSignIn(props.returnTo);
  return (
    <SignInForm
      error={error}
      pending={pending}
      onSubmit={(form) =>
        void submit(async () => {
          const answer = await signInWithPassword({
            email: textOf(form, "email"),
            password: textOf(form, "password"),
          });
          return answer.ok ? null : refusals[answer.reason];
        })
      }
    >
      <label className="flex flex-col gap-2 font-medium">
        Correo electrónico
        <input className={control} name="email" type="email" autoComplete="username" required />
      </label>
      <label className="flex flex-col gap-2 font-medium">
        Contraseña
        <input
          className={control}
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </label>
    </SignInForm>
  );
}

/** The dev sign-in, with no Better Auth secret: pick a member of the dev organization. */
export function DevSignIn(props: {
  members: readonly { userId: string; name: string; role: Role }[];
  returnTo: string;
}) {
  const { error, pending, submit } = useSignIn(props.returnTo);
  return (
    <SignInForm
      error={error}
      pending={pending}
      onSubmit={(form) =>
        void submit(async () => {
          const answer = await signInAsDevMember({ data: { userId: textOf(form, "member") } });
          return answer.ok ? null : failed;
        })
      }
    >
      <label className="flex flex-col gap-2 font-medium">
        Miembro
        <select className={control} name="member">
          {props.members.map((member) => (
            <option key={member.userId} value={member.userId}>
              {`${member.name} (${roleLabels[member.role]})`}
            </option>
          ))}
        </select>
      </label>
    </SignInForm>
  );
}
