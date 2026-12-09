/** "every Monday 9am" → cron. Returns null when the phrase is not a schedule. */
export function phraseToCron(phrase: string): string | null {
  const text = phrase.trim().toLowerCase();
  const clock = text.match(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)?/);
  let minute = 0;
  let hour = 9;
  if (clock) {
    hour = Number(clock[1]);
    minute = clock[2] ? Number(clock[2]) : 0;
    const mer = clock[3];
    if (mer === "pm" && hour < 12) hour += 12;
    if (mer === "am" && hour === 12) hour = 0;
    if (!mer && hour > 23) return null;
  }
  if (hour > 23 || minute > 59) return null;
  const days: Record<string, number> = { sunday: 0, monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6 };
  const day = Object.keys(days).find((name) => text.includes(name));
  if (/every\s+monday/.test(text) || (day === "monday" && /every|each/.test(text))) return `${minute} ${hour} * * 1`;
  if (day && /every|each/.test(text)) return `${minute} ${hour} * * ${days[day]}`;
  if (/every day|daily/.test(text)) return `${minute} ${hour} * * *`;
  if (/weekday/.test(text)) return `${minute} ${hour} * * 1-5`;
  return null;
}
