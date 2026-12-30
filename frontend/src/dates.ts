/** Today plus N days as YYYY-MM-DD in the user's time zone. toISOString() would use UTC. */
export function localDate(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/** Whole days from today until a YYYY-MM-DD date. Negative when it has passed. */
export function daysUntil(date: string): number {
  // Comparing both dates at UTC midnight keeps daylight saving changes out of the result.
  return Math.round((Date.parse(date) - Date.parse(localDate())) / 86_400_000);
}

export function formatDate(date: string): string {
  return new Date(date).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  });
}

/** "Today", "Yesterday", "5 days ago", then the date. */
export function formatAgo(timestamp: string): string {
  const days = daysSince(timestamp);
  if (days <= 0) return "Today";
  if (days === 1) return "Yesterday";
  if (days < 30) return `${days} days ago`;
  return new Date(timestamp).toLocaleDateString("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

/** Calendar days between a moment and today, in the user's time zone. */
export function daysSince(timestamp: string): number {
  const midnight = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  return Math.round((midnight(new Date()) - midnight(new Date(timestamp))) / 86_400_000);
}

export function formatDateTime(timestamp: string): string {
  return new Date(timestamp).toLocaleString("en", { dateStyle: "medium", timeStyle: "short" });
}

export function describeDeadline(date: string): string {
  const days = daysUntil(date);
  if (days < 0) return "Deadline passed";
  if (days === 0) return "Due today";
  if (days === 1) return "Due tomorrow";
  if (days <= 14) return `Due in ${days} days`;
  return `Due ${formatDate(date)}`;
}
