import Link from "next/link";
import { DueBadge } from "@/components/DueBadge";
import { SERVICES, TODAY } from "@/config";
import { formatDisplayDate } from "@/domain/dates";
import {
  dueDate,
  dueStatus,
  findDuplicateReferences,
  isStage,
  STAGE_LABELS,
  STAGES,
  type Stage,
} from "@/domain/orders";
import { listOrders } from "@/server/orders";

export const dynamic = "force-dynamic";

type UrgencyFilter = "late" | "at_risk" | "late_or_at_risk";

function parseUrgencyFilter(raw: string | undefined): UrgencyFilter | null {
  if (raw === "late" || raw === "at_risk" || raw === "late_or_at_risk") {
    return raw;
  }
  return null;
}

export default async function OrdersPage({
  searchParams,
}: {
  searchParams: Promise<{ stage?: string; status?: string }>;
}) {
  const params = await searchParams;
  const activeStage: Stage | null =
    params.stage && isStage(params.stage) ? params.stage : null;
  const activeStatus = parseUrgencyFilter(params.status);

  const orders = await listOrders();
  const duplicates = findDuplicateReferences(orders);

  const filtered = orders.filter((order) => {
    if (activeStage && order.stage !== activeStage) return false;
    if (activeStatus) {
      const status = dueStatus(order, TODAY);
      if (activeStatus === "late" && status !== "LATE") return false;
      if (activeStatus === "at_risk" && status !== "AT_RISK") return false;
      if (
        activeStatus === "late_or_at_risk" &&
        status !== "LATE" &&
        status !== "AT_RISK"
      ) {
        return false;
      }
    }
    return true;
  });

  const hasFilters = activeStage !== null || activeStatus !== null;

  return (
    <>
      <div className="page-head">
        <h1>All orders</h1>
        <p className="page-meta tabular">
          Showing {filtered.length} of {orders.length} orders
        </p>
      </div>

      <form method="get" action="/" className="filter-bar">
        <div className="field">
          <label htmlFor="filter-stage">Stage</label>
          <select
            id="filter-stage"
            name="stage"
            defaultValue={activeStage ?? ""}
          >
            <option value="">All stages</option>
            {STAGES.map((stage) => (
              <option key={stage} value={stage}>
                {STAGE_LABELS[stage]}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-status">Deadline status</label>
          <select
            id="filter-status"
            name="status"
            defaultValue={activeStatus ?? ""}
          >
            <option value="">All deadlines</option>
            <option value="late">Late</option>
            <option value="at_risk">At risk</option>
            <option value="late_or_at_risk">Late or at risk</option>
          </select>
        </div>

        <button type="submit" className="btn">
          Apply filters
        </button>

        {hasFilters && (
          <Link href="/" className="btn btn-secondary">
            Clear filters
          </Link>
        )}
      </form>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <p>No orders match the current filters.</p>
          <Link href="/">Clear filters to show all orders</Link>
        </div>
      ) : (
        <div className="table-wrap">
          <table className="ledger-table">
            <thead>
              <tr>
                <th scope="col">Reference</th>
                <th scope="col">Customer</th>
                <th scope="col">Service</th>
                <th scope="col">Stage</th>
                <th scope="col">Due date</th>
                <th scope="col">Needed by</th>
                <th scope="col">Status</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((order) => {
                const due = dueDate(order);
                const status = dueStatus(order, TODAY);
                const dupRefs = duplicates.get(order.reference);

                return (
                  <tr key={order.reference}>
                    <td data-label="Reference" className="tabular">
                      <Link href={`/orders/${order.reference}`}>
                        {order.reference}
                      </Link>
                    </td>
                    <td data-label="Customer">
                      <div>{order.customerName}</div>
                      {dupRefs && dupRefs.length > 0 && (
                        <div className="flag-note">
                          Possible duplicate of {dupRefs.join(", ")}
                        </div>
                      )}
                    </td>
                    <td data-label="Service">{SERVICES[order.service].label}</td>
                    <td data-label="Stage">
                      <div>
                        {order.stage === "ON_HOLD" ? (
                          <span className="badge badge-hold">
                            {STAGE_LABELS[order.stage]}
                          </span>
                        ) : (
                          STAGE_LABELS[order.stage]
                        )}
                      </div>
                      {order.stage === "ON_HOLD" && (
                        <div className="hold-note">
                          {order.holdReason || "No reason recorded"}
                        </div>
                      )}
                    </td>
                    <td data-label="Due date" className="tabular">
                      {formatDisplayDate(due)}
                    </td>
                    <td data-label="Needed by" className="tabular">
                      {order.neededBy ? formatDisplayDate(order.neededBy) : "—"}
                    </td>
                    <td data-label="Status">
                      <DueBadge status={status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
