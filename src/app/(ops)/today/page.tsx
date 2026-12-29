import Link from "next/link";
import { DueBadge } from "@/components/DueBadge";
import { PICK_LIMIT, SERVICES, TODAY } from "@/config";
import { formatDisplayDate } from "@/domain/dates";
import {
  dueStatus,
  findDuplicateReferences,
  STAGE_LABELS,
} from "@/domain/orders";
import { pickOrders } from "@/domain/picks";
import { listOrders } from "@/server/orders";

export const dynamic = "force-dynamic";

export default async function TodayPickListPage() {
  const orders = await listOrders();
  const picks = pickOrders(orders, TODAY, PICK_LIMIT);
  const duplicates = findDuplicateReferences(orders);

  return (
    <>
      <div className="page-head">
        <h1>Today&apos;s pick list</h1>
        <p className="page-meta tabular">
          {picks.length} prioritised orders for {formatDisplayDate(TODAY)}
        </p>
      </div>

      {picks.length === 0 ? (
        <div className="empty-state">
          <p>No open orders need attention today.</p>
          <Link href="/">View all orders</Link>
        </div>
      ) : (
        <ol className="pick-list">
          {picks.map((pick, index) => {
            const status = dueStatus(pick.order, TODAY);
            const dupRefs = duplicates.get(pick.order.reference);
            return (
              <li key={pick.order.reference} className="pick-row">
                <div className="pick-rank tabular">{index + 1}.</div>
                <div>
                  <div className="pick-top">
                    <Link
                      href={`/orders/${pick.order.reference}`}
                      className="pick-ref tabular"
                    >
                      {pick.order.reference}
                    </Link>
                    <span>{pick.order.customerName}</span>
                    <span className="page-meta">
                      {SERVICES[pick.order.service].label}
                    </span>
                    <span className="badge">
                      {STAGE_LABELS[pick.order.stage]}
                    </span>
                    <DueBadge status={status} />
                  </div>
                  <div className="pick-details">
                    <span className="tabular">
                      Deadline: <strong>{formatDisplayDate(pick.deadline)}</strong>
                    </span>
                    <span className="pick-reason">{pick.reason}</span>
                    <span className="pick-next">Next: {pick.nextStep}</span>
                  </div>
                  {dupRefs && (
                    <div className="flag-note">
                      Possible duplicate of {dupRefs.join(", ")}. Check before
                      working on both.
                    </div>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
