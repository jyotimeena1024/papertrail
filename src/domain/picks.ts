import { AT_RISK_WORKING_DAYS, PICK_LIMIT } from "@/config";
import { addWorkingDays, workingDaysBetween } from "@/domain/dates";
import { dueDate, type OrderRecord, type Stage } from "@/domain/orders";

export interface PickItem {
  order: OrderRecord;
  deadline: string;
  reason: string;
  nextStep: string;
}

const STAGE_COMPLETION_RANK: Record<Stage, number> = {
  ON_HOLD: 0,
  RECEIVED: 1,
  DOCS_CHECKED: 2,
  SUBMITTED: 3,
  ISSUED: 4,
  DELIVERED: 5,
};

const NEXT_STEPS: Record<Exclude<Stage, "DELIVERED">, string> = {
  RECEIVED: "Check the documents",
  DOCS_CHECKED: "Submit the application",
  SUBMITTED: "Chase the issuing office",
  ISSUED: "Send it to the customer",
  ON_HOLD: "Contact the customer to clear the hold",
};

function describeDeadline(
  today: string,
  deadline: string,
  source: "due" | "neededBy"
): string {
  const diff = workingDaysBetween(today, deadline);

  if (diff < 0) {
    const days = Math.abs(diff);
    const unit = days === 1 ? "working day" : "working days";
    return source === "neededBy"
      ? `${days} ${unit} past the customer's needed-by date.`
      : `${days} ${unit} past its due date.`;
  }

  if (diff === 0) {
    return source === "neededBy"
      ? "Customer needs it today (needed-by date)."
      : "Its due date is today.";
  }

  if (diff === 1) {
    return source === "neededBy"
      ? "Customer needs it tomorrow (1 working day, needed-by date)."
      : "Due in 1 working day (set by its due date).";
  }

  return source === "neededBy"
    ? `Customer needs it in ${diff} working days (needed-by date).`
    : `Due in ${diff} working days (set by its due date).`;
}

export function pickOrders(
  orders: readonly OrderRecord[],
  today: string,
  limit = PICK_LIMIT
): PickItem[] {
  if (limit <= 0) return [];
  const urgentCutoff = addWorkingDays(today, AT_RISK_WORKING_DAYS);

  const candidates = orders
    .filter((order): order is OrderRecord & { stage: Exclude<Stage, "DELIVERED"> } => {
      return order.stage !== "DELIVERED";
    })
    .map((order) => {
      const due = dueDate(order);
      const useNeededBy = order.neededBy !== null && order.neededBy < due;
      const deadline = useNeededBy ? order.neededBy! : due;
      const source: "due" | "neededBy" = useNeededBy ? "neededBy" : "due";
      const isWaiting = order.stage === "SUBMITTED" || order.stage === "ON_HOLD";
      const deprioritised = isWaiting && deadline > urgentCutoff;

      return {
        order,
        deadline,
        deprioritised,
        reason: describeDeadline(today, deadline, source),
        nextStep: NEXT_STEPS[order.stage],
      };
    });

  candidates.sort((a, b) => {
    if (a.deprioritised !== b.deprioritised) {
      return a.deprioritised ? 1 : -1;
    }
    if (a.deadline !== b.deadline) {
      return a.deadline < b.deadline ? -1 : 1;
    }
    const rankDiff =
      STAGE_COMPLETION_RANK[b.order.stage] - STAGE_COMPLETION_RANK[a.order.stage];
    if (rankDiff !== 0) return rankDiff;
    return a.order.reference.localeCompare(b.order.reference);
  });

  return candidates.slice(0, limit).map(({ order, deadline, reason, nextStep }) => ({
    order,
    deadline,
    reason,
    nextStep,
  }));
}
