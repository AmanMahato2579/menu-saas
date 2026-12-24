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

export interface MovedSessionInfo {
  tableNumber: number;
  tableToken: string;
  /** Ready-to-use URL of the customer menu at the new table. */
  redirectPath: string;
}

/**
 * When a session was moved to a different table, the old table's QR token no
 * longer authorises it. This lookup distinguishes "session was moved" from
 * "session does not exist" so the customer can be redirected instead of
 * silently losing their cart and bill.
 */
export async function findMovedSession(
  tableToken: string | null | undefined,
  sessionId: string
): Promise<MovedSessionInfo | null> {
  if (!tableToken || !sessionId) return null;

  const scannedTable = await prisma.table.findFirst({
    where: {
      qrToken: tableToken,
      isActive: true,
      restaurant: { isActive: true },
    },
    select: { id: true, restaurantId: true },
  });
  if (!scannedTable) return null;

  const session = await prisma.tableSession.findFirst({
    where: {
      id: sessionId,
      restaurantId: scannedTable.restaurantId,
      status: "ACTIVE",
      tableId: { not: scannedTable.id },
    },
    select: {
      tableId: true,
      table: {
        select: {
          qrToken: true,
          tableNumber: true,
          restaurant: { select: { slug: true } },
        },
      },
    },
  });
  if (!session) return null;

  const transfer = await prisma.tableTransfer.findFirst({
    where: {
      sessionId,
      restaurantId: scannedTable.restaurantId,
      fromTableId: scannedTable.id,
      toTableId: session.tableId,
    },
    select: { id: true },
  });
  if (!transfer) return null;

  const { qrToken, tableNumber, restaurant } = session.table;
  return {
    tableNumber,
    tableToken: qrToken,
    redirectPath: `/r/${restaurant.slug}/t/${qrToken}`,
  };
}

