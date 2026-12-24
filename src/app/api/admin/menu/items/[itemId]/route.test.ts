import { beforeEach, describe, expect, it, vi } from "vitest";
import { Prisma } from "@prisma/client";

const { authMock, prismaMock, guardMock } = vi.hoisted(() => ({
  authMock: vi.fn(),
  prismaMock: {
    menuItem: { findFirst: vi.fn(), delete: vi.fn() },
    orderItem: { count: vi.fn() },
  },
  guardMock: vi.fn(),
}));

vi.mock("@/lib/auth", () => ({ auth: authMock }));
vi.mock("@/lib/prisma", () => ({ prisma: prismaMock }));
vi.mock("@/lib/admin-api-guard", () => ({ enforceAdminApiFeature: guardMock }));

import { DELETE } from "./route";

const params = { params: Promise.resolve({ itemId: "cmxxf0iyt000pla080pp1py2d" }) };

describe("DELETE /api/admin/menu/items/[itemId]", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    authMock.mockResolvedValue({ user: { restaurantId: "rest-1" } });
    guardMock.mockResolvedValue(null);
    prismaMock.menuItem.findFirst.mockResolvedValue({ id: "cmxxf0iyt000pla080pp1py2d" });
    prismaMock.orderItem.count.mockResolvedValue(0);
    prismaMock.menuItem.delete.mockResolvedValue({ id: "cmxxf0iyt000pla080pp1py2d" });
  });

  it("deletes an item without order history", async () => {
    const res = await DELETE(new Request("http://localhost/api/admin/menu/items/x", { method: "DELETE" }), params);
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ success: true });
    expect(prismaMock.menuItem.delete).toHaveBeenCalledWith({ where: { id: "cmxxf0iyt000pla080pp1py2d" } });
  });

  it("returns a helpful 400 instead of a 500 when the item has order history", async () => {
    prismaMock.orderItem.count.mockResolvedValue(3);
    const res = await DELETE(new Request("http://localhost/api/admin/menu/items/x", { method: "DELETE" }), params);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/order history/i);
    expect(prismaMock.menuItem.delete).not.toHaveBeenCalled();
  });

  it("maps an unexpected foreign key violation to 400", async () => {
    prismaMock.menuItem.delete.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError("Foreign key constraint violated", {
        code: "P2003",
        clientVersion: "6.19.3",
      })
    );
    const res = await DELETE(new Request("http://localhost/api/admin/menu/items/x", { method: "DELETE" }), params);
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toMatch(/order history/i);
  });

  it("returns 404 for an item in another restaurant", async () => {
    prismaMock.menuItem.findFirst.mockResolvedValue(null);
    const res = await DELETE(new Request("http://localhost/api/admin/menu/items/x", { method: "DELETE" }), params);
    expect(res.status).toBe(404);
    expect(prismaMock.orderItem.count).not.toHaveBeenCalled();
  });

  it("returns 401 when unauthenticated", async () => {
    authMock.mockResolvedValue(null);
    const res = await DELETE(new Request("http://localhost/api/admin/menu/items/x", { method: "DELETE" }), params);
    expect(res.status).toBe(401);
  });
});
