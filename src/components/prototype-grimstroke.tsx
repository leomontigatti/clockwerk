// PROTOTYPE for issue 2: three ways to pair the office computer and see whether it is
// connected, by `?variant=` on `/whatsapp`. Made-up data, nothing reaches the server.
// A: a page that is the steps themselves. B: a page with the state, and the pairing in a
// dialog. C: no page: the state sits in the sidebar, on every screen, and opens it all.
import { useNavigate, useSearch } from "@tanstack/react-router";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CopyIcon,
  MessagesSquareIcon,
  MonitorIcon,
  XIcon,
} from "lucide-react";
import { useState } from "react";
import type { ReactNode } from "react";
import * as z from "zod";

import { EmptyState } from "#/components/empty-state.tsx";
import { Button, buttonClass } from "#/components/ui/button.tsx";
import { popupClass } from "#/components/ui/popup.ts";

const variants = { A: "Pasos en la página", B: "Estado y ventana", C: "En la barra lateral" };
const states = { unpaired: "Sin conectar", disconnected: "Apagada", connected: "Conectada" };
const roles = { admin: "Administrador", staff: "Personal" };

export const prototypeSearch = z.object({
  variant: z.enum(["A", "B", "C"]).catch("A"),
  estado: z.enum(["unpaired", "disconnected", "connected"]).catch("unpaired"),
  rol: z.enum(["admin", "staff"]).catch("admin"),
});
type Search = z.infer<typeof prototypeSearch>;
type State = Search["estado"];

const address = "https://clockwerk.example/grimstroke/repuestos-prueba";
const code = "K7QM-2XWD";

function New() {
  return (
    <span className="bg-info/10 text-info-foreground rounded-full px-1.5 text-xs font-medium">
      nuevo
    </span>
  );
}

const copy: Record<State, { title: string; description: string; dot: string }> = {
  unpaired: {
    title: "Ninguna computadora conectada",
    description: "Los mensajes de WhatsApp llegan por la computadora de la oficina.",
    dot: "bg-muted-foreground",
  },
  disconnected: {
    title: "La computadora está desconectada",
    description:
      "Prendela y fijate que tenga internet. Mientras tanto, los mensajes llegan más tarde.",
    dot: "bg-warning",
  },
  connected: {
    title: "La computadora está conectada",
    description: "Tiene que quedar prendida para recibir y enviar mensajes.",
    dot: "bg-success",
  },
};

function Dot({ state }: { state: State }) {
  return <span aria-hidden className={`size-2 shrink-0 rounded-full ${copy[state].dot}`} />;
}

function Copyable({ value, label, large }: { value: string; label: string; large?: boolean }) {
  return (
    <div className="bg-muted flex items-center gap-2 rounded-lg py-1 pr-1 pl-3">
      <span
        className={`min-w-0 flex-1 font-mono break-all ${large ? "py-1 text-2xl tracking-widest" : "text-xs"}`}
      >
        {value}
      </span>
      <Button
        variant="ghost"
        size="icon"
        aria-label={label}
        onClick={() => void navigator.clipboard.writeText(value)}
      >
        <CopyIcon aria-hidden />
      </Button>
    </div>
  );
}

function CodeOrButton() {
  const [shown, setShown] = useState(false);
  return shown ? (
    <div className="flex flex-col gap-1.5">
      <Copyable value={code} label="Copiar código" large />
      <p className="text-muted-foreground text-xs">Sirve una sola vez, hasta las 14:32.</p>
    </div>
  ) : (
    <div>
      <Button onClick={() => setShown(true)}>Crear código</Button>
    </div>
  );
}

function AskAdmin() {
  return <p className="text-muted-foreground">Un administrador puede conectar una computadora.</p>;
}

function Step(props: { number: number; title: string; children?: ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="flex size-6 shrink-0 items-center justify-center rounded-full border text-xs font-medium">
        {props.number}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-2 pt-0.5">
        <p className="font-medium">{props.title}</p>
        {props.children}
      </div>
    </li>
  );
}

/** The three steps, on the page: nothing to open, and the state is the last one. */
export function VariantA({ estado, rol }: Search) {
  const [again, setAgain] = useState(false);
  if (rol === "staff" || (estado !== "unpaired" && !again)) {
    return (
      <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 p-6 pt-16 text-center text-sm">
        <MonitorIcon aria-hidden className="size-8" />
        <p className="flex items-center gap-2 text-base font-medium">
          <Dot state={estado} />
          {copy[estado].title}
        </p>
        <p className="text-muted-foreground max-w-sm">{copy[estado].description}</p>
        {rol === "staff" ? (
          estado === "unpaired" && <AskAdmin />
        ) : (
          <Button variant="link" onClick={() => setAgain(true)}>
            Conectar otra computadora
          </Button>
        )}
      </div>
    );
  }
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col gap-6 p-6 text-sm">
      <div className="flex flex-col gap-1">
        <h2 className="flex items-center gap-2 text-base font-medium">
          Conectá la computadora de la oficina <New />
        </h2>
        <p className="text-muted-foreground">
          {again
            ? "Al conectar otra, la de ahora deja de funcionar."
            : "Los mensajes de WhatsApp llegan por ella, así que tiene que quedar prendida."}
        </p>
      </div>
      <ol className="flex flex-col gap-6">
        <Step number={1} title="En esa computadora, abrí grimstroke" />
        <Step number={2} title="Escribí esta dirección">
          <Copyable value={address} label="Copiar dirección" />
        </Step>
        <Step number={3} title="Escribí el código">
          <CodeOrButton />
        </Step>
      </ol>
      <p className="text-muted-foreground flex items-center gap-2 border-t pt-4">
        <Dot state="unpaired" />
        Esperando a la computadora…
      </p>
    </div>
  );
}

/** A row with the state and one action, as settings are laid out; the pairing opens over it. */
export function VariantB({ estado, rol }: Search) {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-col gap-4 p-6 text-sm">
      <section className="flex flex-col gap-4 rounded-xl border p-4 sm:flex-row sm:items-center">
        <div className="bg-muted flex size-9 shrink-0 items-center justify-center rounded-lg">
          <MonitorIcon aria-hidden className="size-4" />
        </div>
        <div className="flex flex-1 flex-col gap-0.5">
          <p className="flex items-center gap-2 font-medium">
            Computadora de la oficina <New />
          </p>
          <p className="text-muted-foreground flex items-center gap-2">
            <Dot state={estado} />
            {copy[estado].title}. {copy[estado].description}
          </p>
        </div>
        {rol === "admin" ? (
          <Dialog>
            <DialogTrigger className={buttonClass()}>
              {estado === "unpaired" ? "Conectar" : "Conectar otra"}
            </DialogTrigger>
            <DialogBackdrop className="bg-black/30" />
            <DialogContent className="bg-background fixed inset-0 m-auto flex h-fit w-[28rem] max-w-[calc(100vw-2rem)] flex-col gap-4 rounded-xl p-5 text-sm shadow-lg outline-none">
              <div className="flex items-center justify-between">
                <DialogTitle className="flex items-center gap-2 text-base font-medium">
                  Conectar una computadora <New />
                </DialogTitle>
                <DialogClose aria-label="Cerrar" className={buttonClass("ghost", "icon")}>
                  <XIcon aria-hidden />
                </DialogClose>
              </div>
              <p className="text-muted-foreground">
                Abrí grimstroke en la computadora de la oficina y escribí estos dos datos.
              </p>
              <div className="flex flex-col gap-1.5">
                <p className="font-medium">Dirección</p>
                <Copyable value={address} label="Copiar dirección" />
              </div>
              <div className="flex flex-col gap-1.5">
                <p className="font-medium">Código</p>
                <Copyable value={code} label="Copiar código" large />
                <p className="text-muted-foreground text-xs">
                  Sirve una sola vez, hasta las 14:32.
                </p>
              </div>
            </DialogContent>
          </Dialog>
        ) : (
          estado === "unpaired" && <AskAdmin />
        )}
      </section>
    </div>
  );
}

/** The page behind C: any screen, since the state goes along on all of them. */
export function VariantC() {
  return (
    <div className="flex flex-1 p-4">
      <EmptyState
        icon={MessagesSquareIcon}
        title="Todavía no hay conversaciones"
        description="Cuando conectes WhatsApp, los mensajes van a aparecer acá."
      />
    </div>
  );
}

/** C's place in the sidebar: the state always in view, and everything else behind it. */
export function SidebarStatus() {
  const search = prototypeSearch.safeParse(useSearch({ strict: false }));
  if (!search.success || search.data.variant !== "C") {
    return null;
  }
  const { estado, rol } = search.data;
  return (
    <div className="mt-auto p-2">
      <Popover>
        <PopoverTrigger className="hover:bg-sidebar-accent focus-visible:ring-ring/50 flex w-full items-center gap-2 rounded-md p-2 text-left text-sm outline-none focus-visible:ring-3">
          <MonitorIcon aria-hidden className="size-4 shrink-0" />
          <span className="flex-1">Computadora</span>
          <Dot state={estado} />
          <span className="text-muted-foreground text-xs whitespace-nowrap">{states[estado]}</span>
        </PopoverTrigger>
        <PopoverContent className={`${popupClass} flex w-80 max-w-[85vw] flex-col gap-3 p-4!`}>
          <PopoverTitle className="flex items-center gap-2 font-medium">
            {copy[estado].title} <New />
          </PopoverTitle>
          <p className="text-muted-foreground">{copy[estado].description}</p>
          {rol === "staff" && estado === "unpaired" && <AskAdmin />}
          {rol === "admin" && (
            <div className="flex flex-col gap-3 border-t pt-3">
              <p>
                {estado === "unpaired" ? "Para conectarla" : "Para conectar otra"}, abrí grimstroke
                en la computadora y escribí esta dirección y un código.
              </p>
              <Copyable value={address} label="Copiar dirección" />
              <CodeOrButton />
            </div>
          )}
        </PopoverContent>
      </Popover>
    </div>
  );
}

function next<Key extends string>(all: Record<Key, string>, current: Key, step: 1 | -1): Key {
  const keys = Object.keys(all).filter((key): key is Key => key in all);
  return keys[(keys.indexOf(current) + step + keys.length) % keys.length] ?? current;
}

/** The bar that switches variant, state and role: not part of the design. */
export function PrototypeSwitcher(search: Search) {
  const navigate = useNavigate();
  const go = (change: Partial<Search>) =>
    void navigate({ to: "/whatsapp", search: { ...search, ...change }, replace: true });
  const button = "hover:bg-background/20 flex h-7 items-center rounded-full px-2";
  if (!import.meta.env.DEV) {
    return null;
  }
  return (
    <div className="bg-foreground text-background fixed bottom-4 left-1/2 z-50 flex -translate-x-1/2 items-center gap-1 rounded-full px-2 py-1 text-xs whitespace-nowrap shadow-lg">
      <SwitcherButton
        className={button}
        label="Variante anterior"
        onClick={() => go({ variant: next(variants, search.variant, -1) })}
      >
        <ChevronLeftIcon aria-hidden className="size-4" />
      </SwitcherButton>
      <span className="font-medium">
        {search.variant} <span className="max-md:hidden">({variants[search.variant]})</span>
      </span>
      <SwitcherButton
        className={button}
        label="Variante siguiente"
        onClick={() => go({ variant: next(variants, search.variant, 1) })}
      >
        <ChevronRightIcon aria-hidden className="size-4" />
      </SwitcherButton>
      <SwitcherButton
        className={button}
        label="Cambiar estado"
        onClick={() => go({ estado: next(states, search.estado, 1) })}
      >
        {states[search.estado]}
      </SwitcherButton>
      <SwitcherButton
        className={button}
        label="Cambiar rol"
        onClick={() => go({ rol: next(roles, search.rol, 1) })}
      >
        {roles[search.rol]}
      </SwitcherButton>
    </div>
  );
}

function SwitcherButton(props: {
  className: string;
  label: string;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      title={props.label}
      aria-label={props.label}
      className={props.className}
      onClick={props.onClick}
      onKeyDown={(event) => {
        if (event.key === "Enter") {
          props.onClick();
        }
      }}
    >
      {props.children}
    </div>
  );
}
