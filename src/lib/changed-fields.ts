/** The `fields` that differ from what was `stored` when their form opened: all that a save sends. */
export function changedFields<Fields extends object>(
  fields: Fields,
  stored: { [Key in keyof Fields]?: string | number | null },
): Partial<Fields> {
  const changed: Partial<Fields> = { ...fields };
  for (const key in fields) {
    if (fields[key] === (stored[key] ?? null)) {
      delete changed[key];
    }
  }
  return changed;
}
