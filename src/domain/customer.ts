import { SERVICES } from "@/config";
import { formatDisplayDate } from "@/domain/dates";
import {
  dueDate,
  type ActiveStage,
  type OrderRecord,
  type Stage,
} from "@/domain/orders";

export interface CustomerView {
  reference: string;
  service: string;
  stage: Stage;
  progressStage: ActiveStage;
  isOnHold: boolean;
  isDelivered: boolean;
  statusMessage: string;
  expectedDate: string | null;
}

const STAGE_MESSAGES: Record<Stage, string> = {
  RECEIVED:
    "We have received your order and it is queued for an initial document check.",
  DOCS_CHECKED:
    "We have checked your documents and your order is ready to be submitted.",
  SUBMITTED:
    "Your application has been submitted to the issuing office and we are awaiting their response.",
  ISSUED:
    "Your document has been issued and we are preparing it for delivery.",
  DELIVERED: "Your order has been delivered.",
  ON_HOLD:
    "Your order is paused while we follow up on an item. Our team will be in touch shortly, or please contact us if you need an update.",
};

export function normaliseEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function normaliseReference(reference: string): string {
  return reference.trim().toUpperCase();
}

export function toCustomerView(order: OrderRecord, today: string): CustomerView {
  const due = dueDate(order);
  const isOverdue = order.stage !== "DELIVERED" && due < today;
  const isDelivered = order.stage === "DELIVERED";
  const isOnHold = order.stage === "ON_HOLD";
  const progressStage: ActiveStage =
    order.stage === "ON_HOLD" ? (order.heldFrom ?? "RECEIVED") : order.stage;

  let statusMessage = STAGE_MESSAGES[order.stage];
  if (isOverdue) {
    statusMessage += ` We expected to finish by ${formatDisplayDate(due)}, so it is taking longer than planned. We are sorry about the wait.`;
  } else if (isOnHold) {
    statusMessage += " The expected date below may change.";
  }

  return {
    reference: order.reference,
    service: SERVICES[order.service].label,
    stage: order.stage,
    progressStage,
    isOnHold,
    isDelivered,
    statusMessage,
    expectedDate: isDelivered || isOverdue ? null : due,
  };
}
