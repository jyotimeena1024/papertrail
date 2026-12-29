import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { normaliseEmail, normaliseReference } from "../src/domain/customer";
import { isValidIsoDate } from "../src/domain/dates";
import {
  isHoldableStage,
  isServiceCode,
  isStage,
} from "../src/domain/orders";
import type { PrismaClient } from "../src/generated/prisma/client";
import { disconnectAllDbs, getDb } from "../src/server/db";

interface RawSeedOrder {
  reference: unknown;
  customerName: unknown;
  email: unknown;
  service: unknown;
  receivedOn: unknown;
  stage: unknown;
  stageSince: unknown;
  neededBy: unknown;
  heldFrom: unknown;
  holdReason: unknown;
}

function validateSeedOrder(raw: RawSeedOrder) {
  if (typeof raw.reference !== "string" || !normaliseReference(raw.reference)) {
    throw new Error(`Invalid reference: ${String(raw.reference)}`);
  }
  const reference = normaliseReference(raw.reference);

  if (typeof raw.customerName !== "string" || !raw.customerName.trim()) {
    throw new Error(`Invalid customerName for ${reference}`);
  }
  if (typeof raw.email !== "string" || !normaliseEmail(raw.email)) {
    throw new Error(`Invalid email for ${reference}`);
  }
  if (typeof raw.service !== "string" || !isServiceCode(raw.service)) {
    throw new Error(`Invalid service for ${reference}: ${String(raw.service)}`);
  }
  if (typeof raw.stage !== "string" || !isStage(raw.stage)) {
    throw new Error(`Invalid stage for ${reference}: ${String(raw.stage)}`);
  }
  if (typeof raw.receivedOn !== "string" || !isValidIsoDate(raw.receivedOn)) {
    throw new Error(`Invalid receivedOn for ${reference}`);
  }
  if (typeof raw.stageSince !== "string" || !isValidIsoDate(raw.stageSince)) {
    throw new Error(`Invalid stageSince for ${reference}`);
  }
  if (
    raw.neededBy !== null &&
    (typeof raw.neededBy !== "string" || !isValidIsoDate(raw.neededBy))
  ) {
    throw new Error(`Invalid neededBy for ${reference}`);
  }
  if (raw.stage === "ON_HOLD") {
    if (typeof raw.heldFrom !== "string" || !isHoldableStage(raw.heldFrom)) {
      throw new Error(`Invalid heldFrom for ${reference}`);
    }
  } else if (raw.heldFrom !== null) {
    throw new Error(`Unexpected heldFrom for non-held order ${reference}`);
  }
  if (raw.holdReason !== null && typeof raw.holdReason !== "string") {
    throw new Error(`Invalid holdReason for ${reference}`);
  }

  return {
    reference,
    customerName: raw.customerName.trim(),
    email: normaliseEmail(raw.email),
    service: raw.service,
    receivedOn: raw.receivedOn,
    stage: raw.stage,
    stageSince: raw.stageSince,
    neededBy: raw.neededBy,
    heldFrom: raw.heldFrom as string | null,
    holdReason: raw.holdReason?.trim() || null,
  };
}

export async function seedOrders(prisma: PrismaClient): Promise<void> {
  const jsonPath = path.resolve(process.cwd(), "prisma", "orders.json");
  const rawList = JSON.parse(fs.readFileSync(jsonPath, "utf8")) as RawSeedOrder[];

  for (const raw of rawList) {
    const data = validateSeedOrder(raw);
    const existing = await prisma.order.findUnique({
      where: { reference: data.reference },
      select: { reference: true },
    });
    if (!existing) {
      await prisma.order.create({ data });
    }
  }
}

const isEntrypoint =
  Boolean(process.argv[1]) &&
  path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);

if (isEntrypoint) {
  seedOrders(getDb())
    .then(() => disconnectAllDbs())
    .catch(async (error) => {
      console.error(error);
      await disconnectAllDbs();
      process.exit(1);
    });
}
