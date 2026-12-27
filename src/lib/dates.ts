// Instants as staff read them. The business is in Argentina, which keeps one offset all
// year, so the server and every browser write the same day and hour.

const timeZone = "America/Argentina/Buenos_Aires";
const locale = "es-AR";
const dayMs = 24 * 60 * 60_000;

const time = new Intl.DateTimeFormat(locale, {
  timeZone,
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
const weekday = new Intl.DateTimeFormat(locale, { timeZone, weekday: "long" });
const dayAndMonth = new Intl.DateTimeFormat(locale, { timeZone, day: "numeric", month: "long" });
const fullDate = new Intl.DateTimeFormat(locale, {
  timeZone,
  day: "numeric",
  month: "long",
  year: "numeric",
});
/** `2026-12-25`: what tells two days apart. */
const isoDay = new Intl.DateTimeFormat("sv-SE", { timeZone });

export const timeOf = (at: number) => time.format(at);

/** "3 de marzo de 2027". */
export const dateLabel = (at: number) => fullDate.format(at);

export const dayOf = (at: number) => isoDay.format(at);

/** The day of `at` as one says it on the day of `now`: "Hoy", "Ayer", "Lunes", "3 de marzo". */
export function dayLabel(at: number, now: number) {
  const day = dayOf(at);
  if (day === dayOf(now)) {
    return "Hoy";
  }
  if (day === dayOf(now - dayMs)) {
    return "Ayer";
  }
  if (at < now && day > dayOf(now - 7 * dayMs)) {
    const name = weekday.format(at);
    return name.charAt(0).toUpperCase() + name.slice(1);
  }
  return (day.slice(0, 4) === dayOf(now).slice(0, 4) ? dayAndMonth : fullDate).format(at);
}
