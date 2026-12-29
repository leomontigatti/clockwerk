import { Link, useRouter } from "@tanstack/react-router";
import { MessageCircleOffIcon, TriangleAlertIcon } from "lucide-react";
import type { ReactNode } from "react";

import { Button } from "#/components/ui/button.tsx";
import { EmptyState } from "#/components/ui/empty-state.tsx";
import { TopBar } from "#/components/ui/top-bar.tsx";

/** In place of a conversation. On a phone, where the list is hidden, a bar goes back to it. */
const Notice = ({ children }: { children: ReactNode }) => (
  <>
    <div className="md:hidden">
      <TopBar title="Conversación" parents={[{ label: "Conversaciones", to: "/conversaciones" }]} />
    </div>
    <div className="flex flex-1 p-4">{children}</div>
  </>
);

export const MissingConversation = () => (
  <Notice>
    <EmptyState
      icon={MessageCircleOffIcon}
      title="No encontramos esta conversación"
      description="Elegí otra de la lista."
    >
      <Button render={<Link to="/conversaciones" activeOptions={{ exact: true }} />}>
        Volver a Conversaciones
      </Button>
    </EmptyState>
  </Notice>
);

export function FailedConversation() {
  const router = useRouter();
  return (
    <Notice>
      <EmptyState
        icon={TriangleAlertIcon}
        title="No pudimos cargar esta conversación"
        description="Fijate que tengas internet y probá de nuevo."
      >
        <Button onClick={() => router.invalidate()}>Probar de nuevo</Button>
      </EmptyState>
    </Notice>
  );
}
