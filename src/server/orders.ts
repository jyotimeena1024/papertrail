import { now, TODAY } from "@/config";
import {
  normaliseEmail,
  normaliseReference,
  toCustomerView,
  type CustomerView,
} from "@/domain/customer";
import {
  isHoldableStage,
  isServiceCode,
  isStage,
  planMove,
  STAGE_LABELS,
  type HoldableStage,
  type MoveAction,
  type OrderRecord,
  type Stage,
} from "@/domain/orders";
import type { Order, OrderHistory } from "@/generated/prisma/client";
import { getDb } from "@/server/db";

export interface OrderHistoryEntry {
  id: number;
  at: string;
  actor: string;
  action: MoveAction;
  fromStage: Stage;
  toStage: Stage;
  reason: string | null;
}

export interface OrderWithHistory extends OrderRecord {
  history: OrderHistoryEntry[];
}

export class ValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ValidationError";
  }
}

export class NotFoundError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NotFoundError";
  }
}

export class ConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ConflictError";
  }
}

function toDomainOrder(row: Order): OrderRecord {
  if (!isServiceCode(row.service)) {
    throw new Error(`Unexpected service code in database: ${row.service}`);
  }
  if (!isStage(row.stage)) {
    throw new Error(`Unexpected stage in database: ${row.stage}`);
  }
  let heldFrom: HoldableStage | null = null;
  if (row.heldFrom !== null) {
    if (!isHoldableStage(row.heldFrom)) {
      throw new Error(`Unexpected heldFrom in database: ${row.heldFrom}`);
    }
    heldFrom = row.heldFrom;
  }

  return {
    reference: row.reference,
    customerName: row.customerName,
    email: row.email,
    service: row.service,
    receivedOn: row.receivedOn,
    stage: row.stage,
    stageSince: row.stageSince,
    neededBy: row.neededBy,
    heldFrom,
    holdReason: row.holdReason,
  };
}

function toHistoryEntry(row: OrderHistory): OrderHistoryEntry {
  return {
    id: row.id,
    at: row.at.toISOString(),
    actor: row.actor,
    action: row.action as MoveAction,
    fromStage: row.fromStage as Stage,
    toStage: row.toStage as Stage,
    reason: row.reason,
  };
}

export async function listOrders(): Promise<OrderRecord[]> {
  const rows = await getDb().order.findMany({
    orderBy: { reference: "asc" },
  });
  return rows.map(toDomainOrder);
}

export async function getOrder(
  reference: string
): Promise<OrderWithHistory | null> {
  const normRef = normaliseReference(reference);
  if (!normRef) return null;

  const row = await getDb().order.findUnique({
    where: { reference: normRef },
    include: {
      history: {
        orderBy: [{ at: "asc" }, { id: "asc" }],
      },
    },
  });
  if (!row) return null;

  return {
    ...toDomainOrder(row),
    history: row.history.map(toHistoryEntry),
  };
}

export interface MoveOrderInput {
  reference: string;
  action: MoveAction;
  actor: string;
  reason?: string | null;
  expectedStage: Stage;
}

export async function moveOrder(
  input: MoveOrderInput
): Promise<OrderWithHistory> {
  const normRef = normaliseReference(input.reference);
  if (!normRef) {
    throw new NotFoundError("Order not found.");
  }

  const cleanActor = input.actor.trim();
  if (!cleanActor) {
    throw new ValidationError("Your name is required.");
  }
  if (cleanActor.length > 80) {
    throw new ValidationError("Name must be 80 characters or fewer.");
  }

  const rawReason = input.reason ?? "";
  if (rawReason.length > 500) {
    throw new ValidationError("Reason must be 500 characters or fewer.");
  }
  const cleanReason = rawReason.trim();
  if (input.action === "hold" && !cleanReason) {
    throw new ValidationError("A reason is required to put an order on hold.");
  }

  return getDb().$transaction(async (tx) => {
    const existing = await tx.order.findUnique({
      where: { reference: normRef },
    });
    if (!existing) {
      throw new NotFoundError("Order not found.");
    }

    if (existing.stage !== input.expectedStage) {
      const currentLabel = STAGE_LABELS[existing.stage as Stage] ?? existing.stage;
      const expectedLabel =
        STAGE_LABELS[input.expectedStage] ?? input.expectedStage;
      throw new ConflictError(
        `Order is currently in ${currentLabel}, not ${expectedLabel}. Refresh and try again.`
      );
    }

    const domainOrder = toDomainOrder(existing);
    const next = planMove(domainOrder, input.action, cleanReason);

    // Conditional update prevents double-advances under concurrent requests.
    const updated = await tx.order.updateMany({
      where: { reference: existing.reference, stage: input.expectedStage },
      data: {
        stage: next.stage,
        stageSince: TODAY,
        heldFrom: next.heldFrom,
        holdReason: next.holdReason,
      },
    });
    if (updated.count !== 1) {
      throw new ConflictError(
        "Order moved concurrently. Refresh and try again."
      );
    }

    await tx.orderHistory.create({
      data: {
        orderReference: existing.reference,
        at: now(),
        actor: cleanActor,
        action: input.action,
        fromStage: existing.stage,
        toStage: next.stage,
        reason: input.action === "hold" ? next.holdReason : cleanReason || null,
      },
    });

    const refreshed = await tx.order.findUniqueOrThrow({
      where: { reference: existing.reference },
      include: {
        history: {
          orderBy: [{ at: "asc" }, { id: "asc" }],
        },
      },
    });

    return {
      ...toDomainOrder(refreshed),
      history: refreshed.history.map(toHistoryEntry),
    };
  });
}

export async function findForCustomer(
  reference: string,
  email: string
): Promise<CustomerView | null> {
  const normRef = normaliseReference(reference);
  const normEmail = normaliseEmail(email);
  if (!normRef || !normEmail) return null;

  const row = await getDb().order.findUnique({
    where: { reference: normRef },
  });
  if (!row) return null;
  if (normaliseEmail(row.email) !== normEmail) return null;

  return toCustomerView(toDomainOrder(row), TODAY);
}
