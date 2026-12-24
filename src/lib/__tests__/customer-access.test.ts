import { beforeEach, describe, expect, it, vi } from "vitest";

const { tableFindFirst, sessionFindFirst, transferFindFirst } = vi.hoisted(() => ({
  tableFindFirst: vi.fn(),
  sessionFindFirst: vi.fn(),
  transferFindFirst: vi.fn(),
}));

vi.mock("@/lib/prisma", () => ({
  prisma: {
    table: { findFirst: tableFindFirst },
    tableSession: { findFirst: sessionFindFirst },
    tableTransfer: { findFirst: transferFindFirst },
  },
}));

import { findMovedSession } from "../customer-access";

describe("findMovedSession", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("only reveals move data for the exact session and recorded transfer", async () => {
    tableFindFirst.mockResolvedValue({ id: "table-a", restaurantId: "restaurant-1" });
    sessionFindFirst.mockResolvedValue({
      tableId: "table-b",
      table: {
        qrToken: "table-b-token",
        tableNumber: 2,
        restaurant: { slug: "restaurant" },
      },
    });
    transferFindFirst.mockResolvedValue({ id: "transfer-1" });

    await expect(findMovedSession("table-a-token", "session-1")).resolves.toEqual({
      tableNumber: 2,
      tableToken: "table-b-token",
      redirectPath: "/r/restaurant/t/table-b-token",
    });

    expect(sessionFindFirst).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ id: "session-1" }),
      }),
    );
  });

  it("does not disclose move data when no matching transfer exists", async () => {
    tableFindFirst.mockResolvedValue({ id: "table-a", restaurantId: "restaurant-1" });
    sessionFindFirst.mockResolvedValue({
      tableId: "table-b",
      table: {
        qrToken: "table-b-token",
        tableNumber: 2,
        restaurant: { slug: "restaurant" },
      },
    });
    transferFindFirst.mockResolvedValue(null);

    await expect(findMovedSession("table-a-token", "unrelated-session")).resolves.toBeNull();
  });
});
