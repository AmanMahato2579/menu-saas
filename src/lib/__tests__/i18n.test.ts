import { describe, expect, it } from "vitest";
import { isNepali, nextActionLabel, orderStatusLabel, t } from "../i18n";

describe("i18n", () => {
  it("returns English by default and when no translation exists", () => {
    expect(isNepali(undefined)).toBe(false);
    expect(isNepali("EN")).toBe(false);
    expect(t("EN", "Order", "अर्डर")).toBe("Order");
    expect(t(undefined, "Order", "अर्डर")).toBe("Order");
    expect(t("NEP", "Order")).toBe("Order");
  });

  it("returns the Nepali translation for NEP", () => {
    expect(isNepali("NEP")).toBe(true);
    expect(t("NEP", "Order", "अर्डर")).toBe("अर्डर");
  });

  it("translates known status and action labels only", () => {
    expect(orderStatusLabel("PENDING", "EN")).toBe("Pending");
    expect(orderStatusLabel("PENDING", "NEP")).toBe("पेन्डिङ");
    expect(orderStatusLabel("SOMETHING_NEW", "NEP")).toBe("SOMETHING_NEW");
    expect(nextActionLabel("PREPARING", "EN")).toBe("Mark Ready");
    expect(nextActionLabel("UNKNOWN", "EN")).toBe("UNKNOWN");
  });
});
