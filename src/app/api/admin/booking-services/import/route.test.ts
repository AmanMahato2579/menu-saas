import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, guardMock, prismaMock, txMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  guardMock: vi.fn(),
  txMock: { bookableService: { create: vi.fn(), update: vi.fn() } },
  prismaMock: {
    bookableService: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/admin-api-guard", () => ({ enforceAdminApiFeature: guardMock }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { POST } from "./route";

const payload = {
  services: [
    {
      name: "Deluxe Room",
      type: "ROOM",
      price: 5000,
      capacity: 2,
      venueCount: 3,
      slotDurationMinutes: 120,
      openingMinutes: 480,
      closingMinutes: 1320,
      isBookable: true,
      isActive: true,
    },
    {
      name: "Pool Pass",
      type: "POOL",
      price: 800,
      capacity: 4,
      venueCount: 1,
      slotDurationMinutes: 60,
      openingMinutes: 480,
      closingMinutes: 1380,
      isBookable: true,
      isActive: true,
    },
  ],
};

function request(body: unknown) {
  return new Request("http://localhost/api/admin/booking-services/import", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/booking-services/import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ user: { restaurantId: "rest-1" } });
    guardMock.mockResolvedValue(null);
    prismaMock.bookableService.findMany.mockResolvedValue([{ id: "svc-1", name: "Deluxe Room" }]);
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) => fn(txMock));
    txMock.bookableService.create.mockResolvedValue({});
    txMock.bookableService.update.mockResolvedValue({});
  });

  it("updates existing services when updateExisting is true", async () => {
    const res = await POST(request({ ...payload, updateExisting: true }));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({ created: 1, updated: 1, skipped: 0 });
    expect(txMock.bookableService.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "svc-1" }, data: expect.objectContaining({ price: 5000 }) })
    );
    expect(txMock.bookableService.create).toHaveBeenCalledTimes(1);
  });

  it("skips existing services by default", async () => {
    const res = await POST(request(payload));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({ created: 1, updated: 0, skipped: 1 });
    expect(txMock.bookableService.update).not.toHaveBeenCalled();
  });

  it("updates a service created earlier in the same paste instead of inserting a duplicate", async () => {
    txMock.bookableService.create.mockResolvedValueOnce({ id: "svc-new", name: "Pool Pass" });
    const res = await POST(request({
      services: [payload.services[1], { ...payload.services[1], price: 950 }],
      updateExisting: true,
    }));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({ created: 1, updated: 1, skipped: 0 });
    expect(txMock.bookableService.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "svc-new" }, data: expect.objectContaining({ price: 950 }) })
    );
  });
});
