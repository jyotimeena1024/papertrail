import Link from "next/link";
import { notFound } from "next/navigation";
import { DueBadge } from "@/components/DueBadge";
import { MoveControls } from "@/components/MoveControls";
import { SERVICES, TODAY } from "@/config";
import { formatDisplayDate, formatUtcDateTime } from "@/domain/dates";
import {
  dueDate,
  dueStatus,
  findDuplicateReferences,
  STAGE_LABELS,
} from "@/domain/orders";
import { getOrder, listOrders } from "@/server/orders";

export const dynamic = "force-dynamic";

export default async function OrderDetailPage({
  params,
}: {
  params: Promise<{ reference: string }>;
}) {
  const { reference } = await params;
  const order = await getOrder(reference);
  if (!order) {
    notFound();
  }

  const allOrders = await listOrders();
  const duplicates = findDuplicateReferences(allOrders).get(order.reference);
  const due = dueDate(order);
  const status = dueStatus(order, TODAY);

  return (
    <>
      <div className="page-head">
        <h1 className="tabular">{order.reference}</h1>
        <Link href="/">Back to all orders</Link>
      </div>

      {duplicates && duplicates.length > 0 && (
        <div className="notice-banner" role="note">
          Possible duplicate of{" "}
          {duplicates.map((ref, i) => (
            <span key={ref}>
              {i > 0 ? ", " : ""}
              <Link href={`/orders/${ref}`}>{ref}</Link>
            </span>
          ))}{" "}
          (same customer email, service, and received date).
        </div>
      )}

      <div className="detail-grid">
        <section className="panel" aria-labelledby="details-heading">
          <h2 id="details-heading">Order details</h2>
          <dl className="detail-list">
            <dt>Customer</dt>
            <dd>{order.customerName}</dd>

            <dt>Email</dt>
            <dd>{order.email}</dd>

            <dt>Service</dt>
            <dd>{SERVICES[order.service].label}</dd>

            <dt>Current stage</dt>
            <dd>
              {STAGE_LABELS[order.stage]}
              {order.stage === "ON_HOLD" && order.heldFrom && (
                <> (paused from {STAGE_LABELS[order.heldFrom]})</>
              )}
            </dd>

            {order.stage === "ON_HOLD" && (
              <>
                <dt>Hold reason</dt>
                <dd>{order.holdReason || "No reason recorded"}</dd>
              </>
            )}

            <dt>Received on</dt>
            <dd className="tabular">{formatDisplayDate(order.receivedOn)}</dd>

            <dt>In stage since</dt>
            <dd className="tabular">{formatDisplayDate(order.stageSince)}</dd>

            <dt>Due date</dt>
            <dd className="tabular">
              {formatDisplayDate(due)} <DueBadge status={status} />
            </dd>

            <dt>Needed by</dt>
            <dd className="tabular">
              {order.neededBy ? formatDisplayDate(order.neededBy) : "Not specified"}
            </dd>
          </dl>
        </section>

        <MoveControls
          reference={order.reference}
          currentStage={order.stage}
          heldFrom={order.heldFrom}
        />
      </div>

      <section className="panel" aria-labelledby="history-heading">
        <h2 id="history-heading">Move history</h2>
        {order.history.length === 0 ? (
          <p className="page-meta">No moves recorded yet.</p>
        ) : (
          <div className="table-wrap">
            <table className="ledger-table">
              <thead>
                <tr>
                  <th scope="col">When (UTC)</th>
                  <th scope="col">Who</th>
                  <th scope="col">Action</th>
                  <th scope="col">From</th>
                  <th scope="col">To</th>
                  <th scope="col">Reason</th>
                </tr>
              </thead>
              <tbody>
                {order.history.map((entry) => (
                  <tr key={entry.id}>
                    <td data-label="When (UTC)" className="tabular">
                      {formatUtcDateTime(entry.at)}
                    </td>
                    <td data-label="Who">{entry.actor}</td>
                    <td data-label="Action">{entry.action}</td>
                    <td data-label="From">{STAGE_LABELS[entry.fromStage]}</td>
                    <td data-label="To">{STAGE_LABELS[entry.toStage]}</td>
                    <td data-label="Reason">{entry.reason ?? "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
