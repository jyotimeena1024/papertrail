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
  const what = source === "neededBy" ? "Customer's needed-by date" : "Due date";
  if (deadline === today) return `${what} is today.`;

  const days = Math.abs(workingDaysBetween(today, deadline));
  const unit = days === 1 ? "working day" : "working days";
  if (deadline < today) return `${what} passed ${days} ${unit} ago.`;
  // A needed-by date can fall on a weekend, with no working day left before it.
  if (days === 0) return `${what} is before the next working day.`;
  return `${what} is ${days} ${unit} away.`;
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
