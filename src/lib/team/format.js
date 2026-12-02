// Dates for the team pages, in Lagos time.
const TZ = "Africa/Lagos";
const day = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
const timeLabel = (d) => new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone: TZ }).format(d).toLowerCase();

// "24/04/2024"
export const dateLabel = (iso) => new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "2-digit", year: "numeric", timeZone: TZ }).format(new Date(iso));

// { day: "Today" | "Yesterday" | "23/04/2024" | "Never", time: "7:54 am" }
export function lastLoginLabel(iso) {
  if (!iso) return { day: "Never", time: "" };
  const d = new Date(iso);
  if (day(d) === day(new Date())) return { day: "Today", time: timeLabel(d) };
  if (day(d) === day(new Date(Date.now() - 864e5))) return { day: "Yesterday", time: timeLabel(d) };
  return { day: dateLabel(iso), time: timeLabel(d) };
}
