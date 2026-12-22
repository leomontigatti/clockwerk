import { createFileRoute, redirect } from "@tanstack/react-router";

// The app opens on the inbox.
export const Route = createFileRoute("/_app/")({
  beforeLoad: () => {
    throw redirect({ to: "/conversaciones" });
  },
});
