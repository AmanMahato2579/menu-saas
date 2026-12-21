/**
 * Qveyra brand constants.
 * Keep brand-identifying strings in one place so swaps are a single change.
 * Items marked "DO NOT HARDCODE YET" in handoff are intentionally centralized here.
 */
export const BRAND = {
  name: "Qveyra",
  /** Spelled exactly as specified. */
  wordmark: "Qveyra",
  // TODO(brand): final tagline pending approval.
  tagline: "Digitalization, made simple.",
  // TODO(brand): product names may still change.
  products: {
    web: "Qveyra Web",
    track: "Qveyra Track",
    book: "Qveyra Book",
    menu: "Qveyra Menu",
  },
  // TODO(brand): final domain/social/contact pending.
  domain: "",
  contact: {
    phone: "",
    whatsapp: "",
    email: "",
  },
  social: {
    facebook: "",
    instagram: "",
    tiktok: "",
  },
} as const;

export const BRAND_META = {
  title: "Qveyra – Digitalization, made simple",
  description:
    "Qveyra builds websites for service businesses and adds simple tools for order tracking and booking, so customers get updates without calling and your team saves time.",
} as const;
