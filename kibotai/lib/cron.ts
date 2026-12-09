type Field = { kind: "any" } | { kind: "step"; step: number } | { kind: "list"; values: number[] };

function parseField(source: string, min: number, max: number): Field {
  if (source === "*") return { kind: "any" };
  if (source.startsWith("*/")) {
    const step = Number(source.slice(2));
    if (!Number.isInteger(step) || step <= 0) throw new Error(`Invalid cron step: ${source}`);
    return { kind: "step", step };
  }
  const values = source.split(",").flatMap((part) => {
    if (part.includes("-")) {
      const [a, b] = part.split("-").map(Number);
      if (!Number.isInteger(a) || !Number.isInteger(b) || a > b) throw new Error(`Invalid cron range: ${part}`);
      return Array.from({ length: b - a + 1 }, (_, i) => a + i);
    }
    const value = Number(part);
    if (!Number.isInteger(value)) throw new Error(`Invalid cron value: ${part}`);
    return [value];
  });
  if (values.some((value) => value < min || value > max)) throw new Error(`Cron value out of range: ${source}`);
  return { kind: "list", values };
}

function matches(field: Field, value: number) {
  if (field.kind === "any") return true;
  if (field.kind === "step") return value % field.step === 0;
  return field.values.includes(value);
}

export function assertCron(expression: string) {
  const parts = expression.trim().split(/\s+/);
  if (parts.length !== 5) throw new Error("Cron must have 5 fields: minute hour day month weekday.");
  parseField(parts[0], 0, 59);
  parseField(parts[1], 0, 23);
  parseField(parts[2], 1, 31);
  parseField(parts[3], 1, 12);
  parseField(parts[4], 0, 6);
  return expression.trim();
}

export function nextRun(expression: string, from = new Date()) {
  const parts = assertCron(expression).split(/\s+/);
  const minute = parseField(parts[0], 0, 59);
  const hour = parseField(parts[1], 0, 23);
  const day = parseField(parts[2], 1, 31);
  const month = parseField(parts[3], 1, 12);
  const weekday = parseField(parts[4], 0, 6);
  const cursor = new Date(from.getTime());
  cursor.setSeconds(0, 0);
  cursor.setMinutes(cursor.getMinutes() + 1);
  for (let i = 0; i < 60 * 24 * 370; i += 1) {
    const ok =
      matches(minute, cursor.getMinutes()) &&
      matches(hour, cursor.getHours()) &&
      matches(day, cursor.getDate()) &&
      matches(month, cursor.getMonth() + 1) &&
      matches(weekday, cursor.getDay());
    if (ok) return new Date(cursor);
    cursor.setMinutes(cursor.getMinutes() + 1);
  }
  throw new Error("No matching time in the next year.");
}

export function cronMatches(expression: string, date: Date) {
  const parts = assertCron(expression).split(/\s+/);
  return (
    matches(parseField(parts[0], 0, 59), date.getMinutes()) &&
    matches(parseField(parts[1], 0, 23), date.getHours()) &&
    matches(parseField(parts[2], 1, 31), date.getDate()) &&
    matches(parseField(parts[3], 1, 12), date.getMonth() + 1) &&
    matches(parseField(parts[4], 0, 6), date.getDay())
  );
}
