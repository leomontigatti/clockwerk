import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/_app/conversaciones/")({
  head: () => ({ meta: [{ title: "Conversaciones · clockwerk" }] }),
  component: Conversations,
});

function Conversations() {
  return (
    <>
      <header className="flex h-12 items-center border-b px-6">
        <h1 className="text-sm font-medium">Conversaciones</h1>
      </header>
      <div className="flex flex-1 flex-col items-center justify-center gap-1 p-6 text-center text-sm">
        <p className="font-medium">Todavía no hay conversaciones</p>
        <p className="text-muted-foreground">
          Cuando conectes WhatsApp, los mensajes van a aparecer acá.
        </p>
      </div>
    </>
  );
}
