import { BedDouble, Waves, Gamepad2, Mountain, Package } from "lucide-react";

export const TYPE_LABELS: Record<string, { en: string; nep: string }> = {
  ROOM: { en: "Room", nep: "कोठा" },
  POOL: { en: "Swimming Pool", nep: "पौडीपोखरी" },
  TABLE_GAME: { en: "Pool Table / Game", nep: "पूल टेबल / खेल" },
  ADVENTURE: { en: "Adventure", nep: "साहसिक" },
  OTHER: { en: "Other", nep: "अन्य" },
};

export const SERVICE_TYPES = Object.keys(TYPE_LABELS);

export function typeLabel(type: string, language: string): string {
  const entry = TYPE_LABELS[type];
  return entry ? (language === "NEP" ? entry.nep : entry.en) : type;
}

export function typeIcon(type: string) {
  switch (type) {
    case "ROOM": return BedDouble;
    case "POOL": return Waves;
    case "TABLE_GAME": return Gamepad2;
    case "ADVENTURE": return Mountain;
    default: return Package;
  }
}

export function formatPrice(price: string | number): number {
  return Number(price);
}

/** "09:30" from minutes after midnight. */
export function minutesLabel(minutes: number): string {
  const h = String(Math.floor(minutes / 60)).padStart(2, "0");
  const m = String(minutes % 60).padStart(2, "0");
  return `${h}:${m}`;
}

/** "09:30" from an `<input type="time">` value to minutes after midnight. */
export function timeValueToMinutes(value: string): number {
  const [h, m] = value.split(":").map((part) => Number(part));
  return Math.max(0, Math.min(1440, (h || 0) * 60 + (m || 0)));
}

export function formatPlanDuration(minutes: number): string {
  if (minutes >= 43200 && minutes % 43200 === 0) return `${minutes / 43200} month${minutes === 43200 ? "" : "s"}`;
  if (minutes >= 1440) return `${Math.round(minutes / 1440)} day${minutes === 1440 ? "" : "s"}`;
  return `${Math.round(minutes / 60)}h`;
}

export function planUnitToMinutes(value: string, unit: string): number {
  const n = Math.max(1, Math.round(Number(value) || 1));
  if (unit === "months") return n * 43200;
  if (unit === "days") return n * 1440;
  return n * 60;
}
