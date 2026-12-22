import type { Role } from "#/lib/access.ts";

// The organization the dev sign-in signs into, made-up data only: what a fresh
// clone's `pnpm dev` shows.

export const devOrganizationName = "Repuestos Prueba";

/** The password each dev member signs in with on the dev server with Better Auth's secret. */
export const devPassword = "clockwerk-dev";

interface DevPerson {
  userId: string;
  name: string;
  email: string;
}

/** One member per role. */
export const devPeople: Record<Role, DevPerson> = {
  admin: { userId: "dev-admin", name: "Ana Prueba", email: "ana@prueba.example.com" },
  staff: { userId: "dev-staff", name: "Bruno Prueba", email: "bruno@prueba.example.com" },
};
