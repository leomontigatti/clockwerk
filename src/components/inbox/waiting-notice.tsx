import { MonitorOffIcon } from "lucide-react";

import { Alert, AlertDescription, AlertTitle } from "#/components/ui/alert.tsx";
import { useGrimstroke } from "#/hooks/use-grimstroke.ts";
import type { Grimstroke } from "#/hooks/use-grimstroke.ts";

/** Why replies wait instead of going out; null while they go. */
function reasonToWait({ connection, whatsapp }: Grimstroke) {
  switch (connection) {
    case "connected":
      return whatsapp === null || whatsapp.state === "connected"
        ? null
        : "La computadora de la oficina no está conectada a WhatsApp";
    case "disconnected":
      return "La computadora de la oficina está apagada";
    case "unpaired":
      return "No hay ninguna computadora conectada";
    case "unknown":
      return "No sabemos si la computadora de la oficina está conectada";
  }
}

export function WaitingNotice() {
  const reason = reasonToWait(useGrimstroke());
  return (
    reason && (
      <Alert variant="warning" role="status">
        <MonitorOffIcon aria-hidden />
        <AlertTitle>{reason}</AlertTitle>
        <AlertDescription>Tus respuestas salen cuando vuelva.</AlertDescription>
      </Alert>
    )
  );
}
