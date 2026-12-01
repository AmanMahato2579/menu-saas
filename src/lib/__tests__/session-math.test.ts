import { describe, expect, it } from "vitest";
import { computeBill, flattenSessionOrders, isFullyServed, remainingQuantity } from "../session-math";
import type { SessionItem, SessionOrder } from "../session-math";

const item = (overrides: Partial<SessionItem> = {}): SessionItem => ({
  id: "item-1",
  menuItemName: "Momo",
  variantName: null,
  quantity: 2,
  unitPrice: "100.00",
  subtotal: "200.00",
  isSpicy: false,
  note: null,
  status: "SERVED",
  servedQuantity: 2,
  requiresPreparation: true,
  orderId: "order-1",
  orderNumber: 1001,
  orderStatus: "COMPLETED",
  orderSource: "CUSTOMER",
  ...overrides,
});

const billConfig = {
  currency: "NPR",
  isTaxEnabled: true,
  taxRate: 13,
  isServiceChargeEnabled: true,
  serviceChargeRate: 10,
  applyTax: true,
  applyServiceCharge: true,
};

describe("flattenSessionOrders", () => {
  it("drops rejected orders and flattens the rest", () => {
    const orders: SessionOrder[] = [
      {
        id: "o1",
        orderNumber: 1001,
        status: "PENDING",
        source: "CUSTOMER",
        createdAt: "2026-01-01T00:00:00.000Z",
        orderItems: [
          {
            id: "i1",
            menuItemName: "Momo",
            variantName: null,
            quantity: 1,
            unitPrice: "100.00",
            subtotal: "100.00",
            isSpicy: false,
            note: null,
            status: "NEW",
            servedQuantity: 0,
            menuItem: { requiresPreparation: false },
          },
        ],
      },
      {
        id: "o2",
        orderNumber: 1002,
        status: "REJECTED",
        source: "CUSTOMER",
        createdAt: "2026-01-01T00:01:00.000Z",
        orderItems: [
          {
            id: "i2",
            menuItemName: "Chowmein",
            variantName: null,
            quantity: 1,
            unitPrice: "150.00",
            subtotal: "150.00",
            isSpicy: false,
            note: null,
            status: "NEW",
            servedQuantity: 0,
          },
        ],
      },
    ];

    const result = flattenSessionOrders(orders);
    expect(result).toHaveLength(1);
    expect(result[0].menuItemName).toBe("Momo");
    expect(result[0].orderNumber).toBe(1001);
    expect(result[0].requiresPreparation).toBe(false);
  });

  it("handles nullish input", () => {
    expect(flattenSessionOrders(null)).toEqual([]);
    expect(flattenSessionOrders(undefined)).toEqual([]);
  });
});

describe("computeBill", () => {
  it("excludes cancelled items and applies tax + service charge", () => {
    const bill = computeBill(
      [
        item({ id: "a", subtotal: "200.00", status: "SERVED" }),
        item({ id: "b", subtotal: "100.00", status: "CANCELLED" }),
      ],
      billConfig
    );

    expect(bill.subtotal).toBe(200);
    expect(bill.taxAmount).toBe(26);
    expect(bill.serviceChargeAmount).toBe(20);
    expect(bill.total).toBe(246);
    expect(bill.cancelled).toHaveLength(1);
    expect(bill.activeCount).toBe(1);
  });

  it("honours per-session apply flags", () => {
    const bill = computeBill([item({ subtotal: "50.00" })], {
      ...billConfig,
      applyTax: false,
      applyServiceCharge: false,
    });

    expect(bill.taxAmount).toBe(0);
    expect(bill.serviceChargeAmount).toBe(0);
    expect(bill.total).toBe(50);
  });

  it("rounds half-up to two decimal places", () => {
    const bill = computeBill([item({ subtotal: "10.005" })], {
      ...billConfig,
      taxRate: 13,
      serviceChargeRate: 0,
      applyServiceCharge: false,
    });

    expect(bill.subtotal).toBe(10.01);
    expect(bill.taxAmount).toBe(1.3);
    expect(bill.total).toBe(11.31);
  });

  it("counts unserved items and partial serving correctly", () => {
    const bill = computeBill(
      [
        item({ id: "new", status: "NEW" }),
        item({ id: "prep", status: "PREPARING" }),
        item({ id: "done", status: "SERVED" }),
      ],
      billConfig
    );
    expect(bill.unservedCount).toBe(2);
    expect(bill.activeCount).toBe(3);

    expect(remainingQuantity(item({ quantity: 4, servedQuantity: 1 }))).toBe(3);
    expect(remainingQuantity(item({ quantity: 2, servedQuantity: 5 }))).toBe(0);
    expect(isFullyServed(item({ quantity: 2, servedQuantity: 2 }))).toBe(true);
    expect(isFullyServed(item({ status: "PREPARING", quantity: 2, servedQuantity: 1 }))).toBe(false);
  });

  it("is safe with malformed numeric strings", () => {
    const bill = computeBill([item({ subtotal: "not-a-number" })], billConfig);
    expect(bill.subtotal).toBe(0);
    expect(bill.total).toBe(0);
  });
});
