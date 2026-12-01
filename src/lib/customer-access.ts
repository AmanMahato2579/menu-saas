import { prisma } from "@/lib/prisma";

/**
 * Customer-facing access control.
 *
 * A table session id alone is NOT an authorisation token: ids are exposed to
 * the browser. Every customer read/write against a session must also prove
 * knowledge of the table's QR token, which is only available from the physical
 * QR code / table URL. This prevents IDOR across tables and restaurants.
 */
export interface CustomerTableSession {
  id: string;
  status: string;
  restaurantId: string;
  tableId: string;
  customerName: string | null;
}

export async function findSessionByTableToken(
  tableToken: string | null | undefined,
  sessionId: string
): Promise<CustomerTableSession | null> {
  if (!tableToken || !sessionId) return null;

  const table = await prisma.table.findFirst({
    where: {
      qrToken: tableToken,
      isActive: true,
      restaurant: { isActive: true },
    },
    select: { id: true, restaurantId: true },
  });
  if (!table) return null;

  return prisma.tableSession.findFirst({
    where: {
      id: sessionId,
      tableId: table.id,
      restaurantId: table.restaurantId,
    },
    select: {
      id: true,
      status: true,
      restaurantId: true,
      tableId: true,
      customerName: true,
    },
  });
}
