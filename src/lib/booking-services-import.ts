export type ImportedServiceType = "ROOM" | "POOL" | "TABLE_GAME" | "ADVENTURE" | "OTHER";

export interface ImportedBookableService {
  name: string;
  type: ImportedServiceType;
  description: string;
  price: number;
  imageUrl: string;
  capacity: number;
  venueCount: number;
  slotDurationMinutes: number;
  openingMinutes: number;
  closingMinutes: number;
  isBookable: boolean;
  isActive: boolean;
}

export interface BookingServicesTextParseResult {
  services: ImportedBookableService[];
  errors: string[];
}

export const BOOKING_SERVICES_IMPORT_TEMPLATE = `## Create bookable services
Service 1: Deluxe Room
Type | Room
Description | Spacious room with king bed and garden view.
Price | Rs. 4,500
Capacity | 2
Venue Count | 3
Duration | 2 hours
Available from | 08:00
Available until | 22:00
Bookable | ON
Available | ON
Photo URL | https://example.com/room.jpg`;

type MutableService = ImportedBookableService;

function cleanMarkdown(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/`([^`]*)`/g, "$1")
    .replace(/^\s*[-*]\s+/, "")
    .replace(/^\s*#{1,6}\s*/, "")
    .replace(/\*/g, "")
    .trim();
}

function parseAmount(value: string): number | null {
  const match = value.replace(/,/g, "").match(/(?:Rs\.?|NPR)?\s*(\d+(?:\.\d{1,2})?)/i);
  if (!match) return null;
  const amount = Number(match[1]);
  return Number.isFinite(amount) ? amount : null;
}

function parseBoolean(value: string, fallback: boolean): boolean {
  const normalized = value.trim().toLowerCase();
  if (/^(on|yes|true|1|active|enabled)$/.test(normalized)) return true;
  if (/^(off|no|false|0|inactive|disabled)$/.test(normalized)) return false;
  return fallback;
}

function parseIntInRange(value: string, fallback: number, min: number, max: number): number | null {
  const amount = parseAmount(value);
  if (amount == null) return null;
  const rounded = Math.round(amount);
  return rounded >= min && rounded <= max ? rounded : null;
}

/** Accepts "2 hours", "90 minutes", "1.5h", or a bare minute count ("120"). */
function parseDurationMinutes(value: string): number | null {
  const cleaned = value.trim().toLowerCase();
  const hours = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|h)\b/);
  if (hours) return Math.round(Number(hours[1]) * 60);
  const minutes = cleaned.match(/(\d+(?:\.\d+)?)\s*(?:minutes?|mins?|m)\b/);
  if (minutes) return Math.round(Number(minutes[1]));
  const amount = parseAmount(cleaned);
  return amount != null ? Math.round(amount) : null;
}

/** Accepts "08:00", "8:00 AM", "10 PM", or minutes after midnight. */
function parseTimeMinutes(value: string): number | null {
  const cleaned = value.trim().toLowerCase();
  const numeric = cleaned.match(/^(\d{1,2}):(\d{2})(?:\s*(am|pm))?$/);
  if (numeric) {
    let hours = Number(numeric[1]);
    const minutes = Number(numeric[2]);
    const meridiem = numeric[3];
    if (minutes > 59 || hours > 23) return null;
    if (meridiem) {
      if (hours < 1 || hours > 12) return null;
      if (meridiem === "pm" && hours !== 12) hours += 12;
      if (meridiem === "am" && hours === 12) hours = 0;
    }
    return hours * 60 + minutes;
  }
  const short = cleaned.match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)$/);
  if (short) {
    let hours = Number(short[1]);
    const minutes = Number(short[2] ?? 0);
    if (hours < 1 || hours > 12 || minutes > 59) return null;
    if (short[3] === "pm" && hours !== 12) hours += 12;
    if (short[3] === "am" && hours === 12) hours = 0;
    return hours * 60 + minutes;
  }
  return parseIntInRange(cleaned, 0, 0, 1440);
}

function parseServiceType(value: string): ImportedServiceType {
  const normalized = value.trim().toLowerCase();
  if (/room|suite|cabin|villa/i.test(normalized)) return "ROOM";
  if (/pool|swimming/i.test(normalized)) return "POOL";
  if (/table[\s_-]?game|pool[\s_-]?table|game|billiards/i.test(normalized)) return "TABLE_GAME";
  if (/adventure|safari|trek|tour/i.test(normalized)) return "ADVENTURE";
  return "OTHER";
}

export function parseBookingServicesText(source: string): BookingServicesTextParseResult {
  const services: ImportedBookableService[] = [];
  const errors: string[] = [];
  let current: MutableService | null = null;

  const defaults = {
    type: "OTHER" as ImportedServiceType,
    description: "",
    price: 0,
    imageUrl: "",
    capacity: 2,
    venueCount: 1,
    slotDurationMinutes: 60,
    openingMinutes: 480,
    closingMinutes: 1380,
    isBookable: true,
    isActive: true,
  };

  const applyField = (target: MutableService, field: string, value: string) => {
    switch (field) {
      case "name":
      case "service name":
        target.name = value;
        break;
      case "type":
      case "category":
      case "service type":
        target.type = parseServiceType(value);
        break;
      case "description":
        target.description = value;
        break;
      case "price":
      case "rate": {
        const amount = parseAmount(value);
        if (amount == null || amount < 0) errors.push(`Could not read the price for “${target.name}”.`);
        else target.price = amount;
        break;
      }
      case "capacity":
      case "guests": {
        const capacity = parseIntInRange(value, -1, 1, 500);
        if (capacity == null) errors.push(`Capacity for “${target.name}” must be between 1 and 500.`);
        else target.capacity = capacity;
        break;
      }
      case "venue count":
      case "concurrent bookings":
      case "venues": {
        const venueCount = parseIntInRange(value, -1, 1, 100);
        if (venueCount == null) errors.push(`Venue count for “${target.name}” must be between 1 and 100.`);
        else target.venueCount = venueCount;
        break;
      }
      case "duration":
      case "slot duration": {
        const minutes = parseDurationMinutes(value);
        if (minutes == null || minutes < 30 || minutes > 1440) {
          errors.push(`Duration for “${target.name}” must be between 30 minutes and 24 hours.`);
        } else {
          target.slotDurationMinutes = minutes;
        }
        break;
      }
      case "available from":
      case "open from":
      case "opening":
      case "opening time": {
        const minutes = parseTimeMinutes(value);
        if (minutes == null || minutes > 1439) errors.push(`Could not read Available from for “${target.name}”. Use HH:MM.`);
        else target.openingMinutes = minutes;
        break;
      }
      case "available until":
      case "open until":
      case "closing":
      case "closing time": {
        const minutes = parseTimeMinutes(value);
        if (minutes == null || minutes < 1 || minutes > 1440) errors.push(`Could not read Available until for “${target.name}”. Use HH:MM.`);
        else target.closingMinutes = minutes;
        break;
      }
      case "bookable":
        target.isBookable = parseBoolean(value, target.isBookable);
        break;
      case "available":
      case "active":
        target.isActive = parseBoolean(value, target.isActive);
        break;
      case "photo url":
      case "image url":
        target.imageUrl = /^(none|n\/?a|not applicable|[-–—])$/i.test(value)
          ? ""
          : value.replace(/^["']|["']$/g, "");
        break;
      default:
        break;
    }
  };

  const finishService = () => {
    if (!current) return;
    if (!current.name.trim()) {
      errors.push("A bookable service is missing its name.");
    } else {
      if (current.openingMinutes >= current.closingMinutes) {
        errors.push(`Available until must be after Available from for “${current.name}”.`);
      }
      if (
        current.imageUrl &&
        !current.imageUrl.startsWith("/uploads/menu/") &&
        !/^https?:\/\//i.test(current.imageUrl)
      ) {
        errors.push(`The photo URL for “${current.name}” must be an HTTP(S) URL or a menu upload path.`);
      }
      services.push(current);
    }
    current = null;
  };

  for (const rawLine of source.split(/\r?\n/)) {
    const line = cleanMarkdown(rawLine);
    if (!line) continue;

    const serviceHeading = line.match(/^Service\s+\d+\s*:\s*(.+)$/i);
    if (serviceHeading) {
      finishService();
      current = { name: serviceHeading[1].trim(), ...defaults };
      continue;
    }

    if (/^create\s+bookable\s+services/i.test(line)) continue;

    const separator = rawLine.indexOf("|");
    if (separator < 0) continue;
    const field = cleanMarkdown(rawLine.slice(0, separator)).toLowerCase();
    const value = cleanMarkdown(rawLine.slice(separator + 1));

    if (/^(field|example)\b/i.test(field)) continue;

    // Lines before the first service heading define defaults for all services.
    if (!current) {
      switch (field) {
        case "type":
        case "category":
        case "service type":
          defaults.type = parseServiceType(value);
          break;
        case "description":
          defaults.description = value;
          break;
        case "price":
        case "rate": {
          const amount = parseAmount(value);
          if (amount != null && amount >= 0) defaults.price = amount;
          break;
        }
        case "photo url":
        case "image url":
          defaults.imageUrl = /^(none|n\/?a|not applicable|[-–—])$/i.test(value)
            ? ""
            : value.replace(/^["']|["']$/g, "");
          break;
        case "capacity":
        case "guests": {
          const capacity = parseIntInRange(value, -1, 1, 500);
          if (capacity != null) defaults.capacity = capacity;
          break;
        }
        case "venue count":
        case "concurrent bookings":
        case "venues": {
          const venueCount = parseIntInRange(value, -1, 1, 100);
          if (venueCount != null) defaults.venueCount = venueCount;
          break;
        }
        case "duration":
        case "slot duration": {
          const minutes = parseDurationMinutes(value);
          if (minutes != null && minutes >= 30 && minutes <= 1440) defaults.slotDurationMinutes = minutes;
          break;
        }
        case "available from":
        case "open from":
        case "opening":
        case "opening time": {
          const minutes = parseTimeMinutes(value);
          if (minutes != null && minutes <= 1439) defaults.openingMinutes = minutes;
          break;
        }
        case "available until":
        case "open until":
        case "closing":
        case "closing time": {
          const minutes = parseTimeMinutes(value);
          if (minutes != null && minutes >= 1 && minutes <= 1440) defaults.closingMinutes = minutes;
          break;
        }
        case "bookable":
          defaults.isBookable = parseBoolean(value, defaults.isBookable);
          break;
        case "available":
        case "active":
          defaults.isActive = parseBoolean(value, defaults.isActive);
          break;
        default:
          break;
      }
    } else {
      applyField(current, field, value);
    }
  }
  finishService();

  if (services.length === 0) {
    errors.push("No bookable services found. Include headings such as “Service 1: Deluxe Room”.");
  }
  if (services.length > 100) errors.push("A single import can contain at most 100 bookable services.");

  return { services, errors };
}
