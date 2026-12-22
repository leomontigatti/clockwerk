/** A member's role (GLOSSARY.md): both see everything, and an admin also manages the business. */
export const roleNames = ["admin", "staff"] as const;

export type Role = (typeof roleNames)[number];

export const roleLabels: Record<Role, string> = {
  admin: "Administrador",
  staff: "Personal",
};
