/**
 * Shared helpers for booking times.
 *
 * Booking times are stored as minutes after midnight (0–1440). The customer
 * picker and the admin service editor both work with "HH:MM" strings, so the
 * conversions live here to keep them consistent on the server and the client.
 */

/** 480 → "08:00" */
export function minutesToLabel(minutes: number): string {
  const safe = Math.max(0, Math.min(1440, Math.round(minutes)));
  const h = String(Math.floor(safe / 60)).padStart(2, "0");
  const m = String(safe % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/** "08:30" → 510. Invalid input falls back to 0. */
export function labelToMinutes(label: string): number {
  const [h, m] = label.split(":").map((part) => Number(part));
  if (!Number.isFinite(h)) return 0;
  return Math.max(0, Math.min(1440, h * 60 + (Number.isFinite(m) ? m : 0)));
}

/**
 * Minute marks from `from` up to and including `to`, stepped by `step`.
 * The first mark is always `from` so the opening time is always selectable.
 */
export function timeOptions(from: number, to: number, step = 15): number[] {
  const safeStep = Math.max(1, Math.round(step));
  const out: number[] = [];
  for (let m = Math.max(0, Math.round(from)); m <= to; m += safeStep) out.push(m);
  return out;
}
