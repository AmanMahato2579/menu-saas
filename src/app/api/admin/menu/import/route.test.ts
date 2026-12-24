import { beforeEach, describe, expect, it, vi } from "vitest";

const { authMock, guardMock, prismaMock, txMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  guardMock: vi.fn(),
  txMock: {
    category: { create: vi.fn() },
    menuItem: { findMany: vi.fn(), create: vi.fn(), update: vi.fn() },
    menuItemVariant: { deleteMany: vi.fn(), update: vi.fn(), create: vi.fn() },
  },
  prismaMock: {
    category: { findMany: vi.fn() },
    $transaction: vi.fn(),
  },
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/admin-api-guard", () => ({ enforceAdminApiFeature: guardMock }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));

import { POST } from "./route";

const item = {
  name: "Steamed Momo",
  categoryName: "Momo",
  description: "Freshly steamed",
  catalogueType: "PRODUCT",
  specifications: "",
  referenceCode: "",
  unitLabel: "",
  price: 400,
  priceOnRequest: false,
  imageUrl: "",
  isFeatured: false,
  isAvailable: true,
  isDraft: false,
  hasSpicyOption: false,
  hasNoteOption: true,
  requiresPreparation: true,
  ingredients: "",
  discountPercent: 0,
  foodType: "VEG",
  variants: [{ name: "Regular", price: 400 }],
};

const payload = {
  categories: [{ name: "Momo", description: "" }],
  items: [item],
};

function request(body: unknown) {
  return new Request("http://localhost/api/admin/menu/import", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

describe("POST /api/admin/menu/import", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ user: { restaurantId: "rest-1" } });
    guardMock.mockResolvedValue(null);
    prismaMock.category.findMany.mockResolvedValue([{ id: "cat-1", name: "Momo", isActive: true }]);
    prismaMock.$transaction.mockImplementation(async (fn: (tx: typeof txMock) => Promise<unknown>) => fn(txMock));
    txMock.menuItem.findMany.mockResolvedValue([
      {
        id: "item-1",
        name: "Steamed Momo",
        categoryId: "cat-1",
        sortOrder: 0,
        variants: [{ id: "var-1", name: "Regular", sortOrder: 0 }],
      },
    ]);
    txMock.menuItem.create.mockResolvedValue({});
    txMock.menuItem.update.mockResolvedValue({});
    txMock.menuItemVariant.deleteMany.mockResolvedValue({ count: 0 });
    txMock.menuItemVariant.update.mockResolvedValue({});
    txMock.menuItemVariant.create.mockResolvedValue({});
  });

  it("updates matching items and syncs variants in place when updateExisting is true", async () => {
    const res = await POST(request({ ...payload, updateExisting: true }));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({
      categoriesCreated: 0,
      itemsCreated: 0,
      itemsUpdated: 1,
      itemsSkipped: 0,
    });
    expect(txMock.menuItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "item-1" }, data: expect.objectContaining({ price: 400, foodType: "VEG" }) })
    );
    expect(txMock.menuItemVariant.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "var-1" }, data: expect.objectContaining({ name: "Regular" }) })
    );
    expect(txMock.menuItemVariant.deleteMany).toHaveBeenCalledWith({
      where: { menuItemId: "item-1", id: { notIn: ["var-1"] } },
    });
  });

  it("skips matching items by default", async () => {
    const res = await POST(request(payload));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({
      categoriesCreated: 0,
      itemsCreated: 0,
      itemsUpdated: 0,
      itemsSkipped: 1,
    });
    expect(txMock.menuItem.update).not.toHaveBeenCalled();
  });

  it("updates an item created earlier in the same paste instead of inserting a duplicate", async () => {
    txMock.menuItem.findMany.mockResolvedValueOnce([]);
    txMock.menuItem.create.mockResolvedValueOnce({
      id: "item-new",
      name: "Steamed Momo",
      categoryId: "cat-1",
      sortOrder: 1,
      variants: [{ id: "var-new", name: "Regular", sortOrder: 0 }],
    });
    const res = await POST(request({
      ...payload,
      items: [item, { ...item, price: 480, variants: [{ name: "Regular", price: 480 }] }],
      updateExisting: true,
    }));
    expect(res.status).toBe(201);
    await expect(res.json()).resolves.toEqual({
      categoriesCreated: 0,
      itemsCreated: 1,
      itemsUpdated: 1,
      itemsSkipped: 0,
    });
    expect(txMock.menuItem.update).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: "item-new" }, data: expect.objectContaining({ price: 480 }) })
    );
  });

  it("blocks publishing items that still contain the draft review marker", async () => {
    const res = await POST(request({
      ...payload,
      items: [{ ...item, specifications: "VERIFY BEFORE PUBLISH: check details" }],
    }));
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/review marker/i);
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
  });
});
