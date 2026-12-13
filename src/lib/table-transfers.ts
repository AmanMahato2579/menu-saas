import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";

/**
 * Table transfer operations.
 *
 * A dining session — not a table — owns the orders, the bill and the customer's
 * cart. Moving guests therefore only changes `TableSession.tableId`; the
 * session id (and therefore every order and the cart stored under that id)
 * stays the same. Every operation writes an immutable `TableTransfer` audit row
 * so staff can always tell which party moved where.
 */

export type TableTransferKind = "MOVE" | "SWAP" | "MERGE";

export class TableTransferError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly code: string
  ) {
    super(message);
    this.name = "TableTransferError";
  }
}

type Tx = Prisma.TransactionClient;

interface SessionRow {
  id: string;
  tableId: string;
  status: string;
  customerName: string | null;
}

/** Lock table rows in a deterministic order (ascending id) to avoid deadlocks. */
async function lockTables(tx: Tx, restaurantId: string, tableIds: string[]) {
  const unique = Array.from(new Set(tableIds)).sort();
  for (const id of unique) {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "Table"
      WHERE id = ${id} AND "restaurantId" = ${restaurantId}
      FOR UPDATE`;
    if (rows.length === 0) {
      throw new TableTransferError("Table not found in this restaurant.", 404, "TABLE_NOT_FOUND");
    }
  }
}

/** Lock session rows in a deterministic order (ascending id) to avoid deadlocks. */
async function lockSessions(tx: Tx, sessionIds: string[]) {
  const unique = Array.from(new Set(sessionIds)).sort();
  for (const id of unique) {
    const rows = await tx.$queryRaw<{ id: string }[]>`
      SELECT id FROM "TableSession"
      WHERE id = ${id}
      FOR UPDATE`;
    if (rows.length === 0) {
      throw new TableTransferError("Table session not found.", 404, "SESSION_NOT_FOUND");
    }
  }
}

async function readSession(tx: Tx, restaurantId: string, sessionId: string): Promise<SessionRow> {
  const session = await tx.tableSession.findFirst({
    where: { id: sessionId, restaurantId },
    select: { id: true, tableId: true, status: true, customerName: true },
  });
  if (!session) {
    throw new TableTransferError("Table session not found.", 404, "SESSION_NOT_FOUND");
  }
  return session;
}

async function readTable(tx: Tx, restaurantId: string, tableId: string, activeOnly = true) {
  const table = await tx.table.findFirst({
    where: { id: tableId, restaurantId, ...(activeOnly ? { isActive: true } : {}) },
    select: { id: true, tableNumber: true },
  });
  if (!table) {
    throw new TableTransferError("Table not found or disabled.", 404, "TABLE_NOT_FOUND");
  }
  return table;
}

function assertActive(session: SessionRow, action: string) {
  if (session.status !== "ACTIVE") {
    throw new TableTransferError(
      `Only an active session can be ${action}.`,
      409,
      "SESSION_NOT_ACTIVE"
    );
  }
}

export interface TransferInput {
  restaurantId: string;
  sessionId: string;
  movedByUserId?: string | null;
  reason?: string | null;
}

/**
 * Move one session to a free table.
 */
export async function moveSession(input: TransferInput & { toTableId: string }) {
  const { restaurantId, sessionId, toTableId, movedByUserId, reason } = input;

  return prisma.$transaction(async (tx) => {
    const before = await readSession(tx, restaurantId, sessionId);
    assertActive(before, "moved");
    if (before.tableId === toTableId) {
      throw new TableTransferError("The session is already at this table.", 400, "SAME_TABLE");
    }

    const toTable = await readTable(tx, restaurantId, toTableId);
    await lockTables(tx, restaurantId, [before.tableId, toTableId]);
    await lockSessions(tx, [sessionId]);

    // Re-read after locking: a concurrent transfer may have changed the source.
    const session = await readSession(tx, restaurantId, sessionId);
    assertActive(session, "moved");
    if (session.tableId !== before.tableId) {
      throw new TableTransferError(
        "This session changed tables a moment ago. Please retry.",
        409,
        "SESSION_CHANGED"
      );
    }
    const fromTable = await readTable(tx, restaurantId, session.tableId, false);

    const occupied = await tx.tableSession.findFirst({
      where: {
        restaurantId,
        tableId: toTableId,
        status: "ACTIVE",
        id: { not: sessionId },
      },
      select: { id: true, customerName: true },
    });
    if (occupied) {
      throw new TableTransferError(
        `Table ${toTable.tableNumber} is occupied. Swap tables or merge the bills instead.`,
        409,
        "TABLE_OCCUPIED"
      );
    }

    const updated = await tx.tableSession.update({
      where: { id: sessionId },
      data: { tableId: toTableId },
    });

    await tx.tableTransfer.create({
      data: {
        restaurantId,
        sessionId,
        fromTableId: session.tableId,
        toTableId,
        type: "MOVE",
        movedByUserId: movedByUserId ?? null,
        reason: reason?.trim() || null,
      },
    });

    return {
      action: "MOVE" as const,
      sessionId,
      targetTableId: toTableId,
      targetTableNumber: toTable.tableNumber,
      fromTableNumber: fromTable.tableNumber,
      session: updated,
    };
  });
}

/**
 * Swap the tables of two active sessions (Table 1 ↔ Table 3).
 */
export async function swapSessions(
  input: TransferInput & { withSessionId: string }
) {
  const { restaurantId, sessionId, withSessionId, movedByUserId, reason } = input;

  if (sessionId === withSessionId) {
    throw new TableTransferError("Choose a different session to swap with.", 400, "SAME_SESSION");
  }

  return prisma.$transaction(async (tx) => {
    const beforeA = await readSession(tx, restaurantId, sessionId);
    const beforeB = await readSession(tx, restaurantId, withSessionId);
    assertActive(beforeA, "swapped");
    assertActive(beforeB, "swapped");

    await lockTables(tx, restaurantId, [beforeA.tableId, beforeB.tableId]);
    await lockSessions(tx, [sessionId, withSessionId]);

    const a = await readSession(tx, restaurantId, sessionId);
    const b = await readSession(tx, restaurantId, withSessionId);
    assertActive(a, "swapped");
    assertActive(b, "swapped");

    if (a.tableId === b.tableId) {
      throw new TableTransferError("Both sessions are already at the same table.", 409, "SAME_TABLE");
    }
    if (a.tableId !== beforeA.tableId || b.tableId !== beforeB.tableId) {
      throw new TableTransferError(
        "One of these sessions changed tables a moment ago. Please retry.",
        409,
        "SESSION_CHANGED"
      );
    }

    const tableA = await readTable(tx, restaurantId, a.tableId, false);
    const tableB = await readTable(tx, restaurantId, b.tableId, false);

    // The partial unique index allows only one ACTIVE session per table, so we
    // cannot update both rows directly. Temporarily mark B closed (inside this
    // transaction, invisible outside it), move A into B's table, then move B
    // into A's table and restore it to ACTIVE.
    await tx.tableSession.update({
      where: { id: b.id },
      data: { status: "CLOSED", closedAt: new Date() },
    });
    await tx.tableSession.update({
      where: { id: a.id },
      data: { tableId: b.tableId },
    });
    const restoredB = await tx.tableSession.update({
      where: { id: b.id },
      data: { tableId: a.tableId, status: "ACTIVE", closedAt: null },
    });

    await tx.tableTransfer.createMany({
      data: [
        {
          restaurantId,
          sessionId: a.id,
          fromTableId: a.tableId,
          toTableId: b.tableId,
          type: "SWAP",
          movedByUserId: movedByUserId ?? null,
          reason: reason?.trim() || null,
        },
        {
          restaurantId,
          sessionId: b.id,
          fromTableId: b.tableId,
          toTableId: a.tableId,
          type: "SWAP",
          movedByUserId: movedByUserId ?? null,
          reason: reason?.trim() || null,
        },
      ],
    });

    return {
      action: "SWAP" as const,
      sessionId: a.id,
      targetTableId: b.tableId,
      targetTableNumber: tableB.tableNumber,
      fromTableNumber: tableA.tableNumber,
      swappedSession: {
        id: restoredB.id,
        tableId: a.tableId,
        tableNumber: tableA.tableNumber,
      },
    };
  });
}

/**
 * Merge the source session's orders into the target session and close the
 * source. The target keeps its table and its tax/service-charge settings.
 */
export async function mergeSessions(
  input: TransferInput & { intoSessionId: string }
) {
  const { restaurantId, sessionId, intoSessionId, movedByUserId, reason } = input;

  if (sessionId === intoSessionId) {
    throw new TableTransferError("Choose a different bill to merge into.", 400, "SAME_SESSION");
  }

  return prisma.$transaction(async (tx) => {
    const beforeSource = await readSession(tx, restaurantId, sessionId);
    const beforeTarget = await readSession(tx, restaurantId, intoSessionId);
    assertActive(beforeSource, "merged");
    assertActive(beforeTarget, "merged");

    await lockSessions(tx, [sessionId, intoSessionId]);

    const source = await readSession(tx, restaurantId, sessionId);
    const target = await readSession(tx, restaurantId, intoSessionId);
    assertActive(source, "merged");
    assertActive(target, "merged");

    const sourceTable = await readTable(tx, restaurantId, source.tableId, false);
    const targetTable = await readTable(tx, restaurantId, target.tableId, false);

    // `Order` is unique on (tableSessionId, clientRequestId). If both sessions
    // happen to contain the same device-generated request id, clear it on the
    // moved order so historical idempotency keys never collide.
    const targetKeys = new Set(
      (
        await tx.order.findMany({
          where: { tableSessionId: target.id, clientRequestId: { not: null } },
          select: { clientRequestId: true },
        })
      )
        .map((o) => o.clientRequestId)
        .filter((k): k is string => !!k)
    );
    if (targetKeys.size > 0) {
      const sourceOrders = await tx.order.findMany({
        where: { tableSessionId: source.id, clientRequestId: { not: null } },
        select: { id: true, clientRequestId: true },
      });
      const colliding = sourceOrders
        .filter((o) => o.clientRequestId && targetKeys.has(o.clientRequestId))
        .map((o) => o.id);
      if (colliding.length > 0) {
        await tx.order.updateMany({
          where: { id: { in: colliding } },
          data: { clientRequestId: null },
        });
      }
    }

    const moved = await tx.order.updateMany({
      where: { tableSessionId: source.id },
      data: { tableSessionId: target.id },
    });

    await tx.tableSession.update({
      where: { id: source.id },
      data: { status: "CLOSED", closedAt: new Date() },
    });

    // Record the merge on both sessions: the source is closed but remains
    // auditable, and the surviving target bill shows where the merged orders
    // came from.
    await tx.tableTransfer.createMany({
      data: [
        {
          restaurantId,
          sessionId: source.id,
          fromTableId: source.tableId,
          toTableId: target.tableId,
          type: "MERGE",
          movedByUserId: movedByUserId ?? null,
          reason: reason?.trim() || null,
        },
        {
          restaurantId,
          sessionId: target.id,
          fromTableId: source.tableId,
          toTableId: target.tableId,
          type: "MERGE",
          movedByUserId: movedByUserId ?? null,
          reason: reason?.trim() || null,
        },
      ],
    });

    return {
      action: "MERGE" as const,
      sessionId: source.id,
      targetSessionId: target.id,
      targetTableId: target.tableId,
      targetTableNumber: targetTable.tableNumber,
      fromTableNumber: sourceTable.tableNumber,
      movedOrders: moved.count,
    };
  });
}

/**
 * Transfer history for one session, oldest first.
 */
export function getSessionTransfers(sessionId: string, restaurantId: string) {
  return prisma.tableTransfer.findMany({
    where: { sessionId, restaurantId },
    orderBy: { createdAt: "asc" },
    include: {
      fromTable: { select: { tableNumber: true } },
      toTable: { select: { tableNumber: true } },
    },
  });
}
