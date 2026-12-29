import { AT_RISK_WORKING_DAYS, SERVICES, type ServiceCode } from "@/config";
import { addWorkingDays } from "@/domain/dates";

export const ACTIVE_STAGES = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
  "DELIVERED",
] as const;

export const HOLDABLE_STAGES = [
  "RECEIVED",
  "DOCS_CHECKED",
  "SUBMITTED",
  "ISSUED",
] as const;

export const STAGES = [...ACTIVE_STAGES, "ON_HOLD"] as const;
export const MOVE_ACTIONS = ["advance", "hold", "release"] as const;

export type ActiveStage = (typeof ACTIVE_STAGES)[number];
export type HoldableStage = (typeof HOLDABLE_STAGES)[number];
export type Stage = (typeof STAGES)[number];
export type MoveAction = (typeof MOVE_ACTIONS)[number];
export type DueStatus = "DONE" | "LATE" | "AT_RISK" | "ON_TRACK";

export const STAGE_LABELS: Record<Stage, string> = {
  RECEIVED: "Received",
  DOCS_CHECKED: "Documents checked",
  SUBMITTED: "Submitted",
  ISSUED: "Issued",
  DELIVERED: "Delivered",
  ON_HOLD: "On hold",
};

export interface OrderRecord {
  reference: string;
  customerName: string;
  email: string;
  service: ServiceCode;
  receivedOn: string;
  stage: Stage;
  stageSince: string;
  neededBy: string | null;
  heldFrom: HoldableStage | null;
  holdReason: string | null;
}

export interface MoveResult {
  stage: Stage;
  heldFrom: HoldableStage | null;
  holdReason: string | null;
}

export class RuleError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RuleError";
  }
}

export function isServiceCode(value: string): value is ServiceCode {
  return Object.prototype.hasOwnProperty.call(SERVICES, value);
}

export function isStage(value: string): value is Stage {
  return (STAGES as readonly string[]).includes(value);
}

export function isHoldableStage(value: string): value is HoldableStage {
  return (HOLDABLE_STAGES as readonly string[]).includes(value);
}

export function isMoveAction(value: string): value is MoveAction {
  return (MOVE_ACTIONS as readonly string[]).includes(value);
}

export function nextStageFor(stage: Stage): Stage | null {
  const index = (ACTIVE_STAGES as readonly string[]).indexOf(stage);
  if (index < 0 || index >= ACTIVE_STAGES.length - 1) return null;
  return ACTIVE_STAGES[index + 1];
}

export function validActions(stage: Stage): MoveAction[] {
  if (stage === "DELIVERED") return [];
  if (stage === "ON_HOLD") return ["release"];
  return ["advance", "hold"];
}

export function dueDate(order: Pick<OrderRecord, "service" | "receivedOn">): string {
  return addWorkingDays(order.receivedOn, SERVICES[order.service].targetDays);
}

export function dueStatus(
  order: Pick<OrderRecord, "stage" | "service" | "receivedOn">,
  today: string
): DueStatus {
  if (order.stage === "DELIVERED") return "DONE";
  const due = dueDate(order);
  if (due < today) return "LATE";
  const atRiskCutoff = addWorkingDays(today, AT_RISK_WORKING_DAYS);
  if (due <= atRiskCutoff) return "AT_RISK";
  return "ON_TRACK";
}

export function planMove(
  order: Pick<OrderRecord, "stage" | "heldFrom">,
  action: MoveAction,
  reason?: string | null
): MoveResult {
  if (action === "advance") {
    if (order.stage === "DELIVERED") {
      throw new RuleError("Delivered orders cannot be moved.");
    }
    if (order.stage === "ON_HOLD") {
      throw new RuleError("Release the hold before advancing this order.");
    }
    const next = nextStageFor(order.stage);
    if (!next) {
      throw new RuleError("Order cannot be advanced from its current stage.");
    }
    return { stage: next, heldFrom: null, holdReason: null };
  }

  if (action === "hold") {
    if (order.stage === "DELIVERED") {
      throw new RuleError("Delivered orders cannot be put on hold.");
    }
    if (order.stage === "ON_HOLD") {
      throw new RuleError("Order is already on hold.");
    }
    const trimmed = (reason ?? "").trim();
    if (!trimmed) {
      throw new RuleError("A reason is required to put an order on hold.");
    }
    return {
      stage: "ON_HOLD",
      heldFrom: order.stage,
      holdReason: trimmed,
    };
  }

  if (order.stage !== "ON_HOLD") {
    throw new RuleError("Only orders on hold can be released.");
  }
  if (!order.heldFrom || !isHoldableStage(order.heldFrom)) {
    throw new RuleError("Order has no valid previous stage to return to.");
  }
  return {
    stage: order.heldFrom,
    heldFrom: null,
    holdReason: null,
  };
}

export function findDuplicateReferences(
  orders: readonly OrderRecord[]
): Map<string, string[]> {
  const groups = new Map<string, string[]>();
  for (const order of orders) {
    if (order.stage === "DELIVERED") continue;
    const key = `${order.email.trim().toLowerCase()}|${order.service}|${order.receivedOn}`;
    const list = groups.get(key) ?? [];
    list.push(order.reference);
    groups.set(key, list);
  }

  const duplicates = new Map<string, string[]>();
  for (const refs of groups.values()) {
    if (refs.length < 2) continue;
    const sorted = [...refs].sort();
    for (const ref of sorted) {
      duplicates.set(
        ref,
        sorted.filter((other) => other !== ref)
      );
    }
  }
  return duplicates;
}
