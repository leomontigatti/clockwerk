import { createFileRoute } from "@tanstack/react-router";
import { MonitorIcon } from "lucide-react";
import { useState } from "react";

import { ConnectionDot, connectionCopy } from "#/components/grimstroke-state.tsx";
import { PageHeader } from "#/components/page-header.tsx";
import { PairGrimstroke } from "#/components/pair-grimstroke.tsx";
import { Button } from "#/components/ui/button.tsx";
import { useGrimstroke } from "#/hooks/use-grimstroke.ts";

export const Route = createFileRoute("/_app/whatsapp/")({
  head: () => ({ meta: [{ title: "WhatsApp · clockwerk" }] }),
  component: Whatsapp,
});

function Whatsapp() {
  return (
    <>
      <PageHeader title="WhatsApp" />
      <OfficeComputer />
    </>
  );
}

function OfficeComputer() {
  const { viewer } = Route.useRouteContext();
  const { connection, pairedAt, address } = useGrimstroke();
  // When the pairing an admin is replacing was made: once another takes its place, the steps are done.
  const [replacedPairedAt, setReplacedPairedAt] = useState<number | null>(null);
  const isPaired = pairedAt !== null;
  const isReplacing = isPaired && replacedPairedAt === pairedAt;
  const isAdmin = viewer.role === "admin";

  if (isAdmin && !isPaired) {
    return <PairGrimstroke address={address} />;
  }
  if (isAdmin && isReplacing) {
    return <PairGrimstroke address={address} replacing onBack={() => setReplacedPairedAt(null)} />;
  }
  const { title, description } = connectionCopy[connection];
  return (
    <div className="mx-auto flex w-full max-w-xl flex-col items-center gap-3 p-6 pt-16 text-center text-sm">
      <MonitorIcon aria-hidden className="size-8" />
      <h2 className="flex items-center gap-2 text-base font-medium">
        <ConnectionDot connection={connection} />
        {title}
      </h2>
      <p className="text-muted-foreground max-w-sm">{description}</p>
      {isAdmin && (
        <Button variant="link" onClick={() => setReplacedPairedAt(pairedAt)}>
          Conectar otra computadora
        </Button>
      )}
      {!isAdmin && !isPaired && (
        <p className="text-muted-foreground">Un administrador puede conectar una computadora.</p>
      )}
    </div>
  );
}
