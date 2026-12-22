import { createServerFn } from "@tanstack/react-start";

import { withOrganization } from "#/server/with-organization.ts";

/** Who is signed in, from the organization's object. */
export const getViewer = createServerFn({ method: "GET" }).handler(() =>
  withOrganization((organization, caller) => organization.viewer(caller)),
);
