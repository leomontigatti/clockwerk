import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";

import { grimstrokeAddress } from "#/server/grimstroke-address.ts";
import { withOrganization } from "#/server/with-organization.ts";

/** Whether grimstroke is connected, and the address staff type into it to pair it. */
export const getGrimstroke = createServerFn({ method: "GET" }).handler(() =>
  withOrganization(async (organization, caller, organizationId) => {
    const read = await organization.grimstroke(caller);
    if (!read.ok) {
      return { ok: false as const, reason: read.reason };
    }
    return {
      ok: true as const,
      connection: read.connection,
      pairedAt: read.pairedAt,
      whatsapp: read.whatsapp,
      address: grimstrokeAddress(new URL(getRequest().url).origin, organizationId),
    };
  }),
);

export const createPairingCode = createServerFn({ method: "POST" }).handler(() =>
  withOrganization((organization, caller) => organization.createPairingCode(caller)),
);
