/** The address staff type into grimstroke, which is also its inbox's URL. */
export function grimstrokeAddress(origin: string, organizationId: string) {
  return `${origin}/grimstroke/${organizationId}`;
}
