import type { DueStatus } from "@/domain/orders";

const BADGE_META: Record<DueStatus, { label: string; className: string }> = {
  LATE: { label: "Late", className: "badge badge-late" },
  AT_RISK: { label: "At risk", className: "badge badge-at-risk" },
  ON_TRACK: { label: "On track", className: "badge badge-on-track" },
  DONE: { label: "Done", className: "badge badge-done" },
};

export function DueBadge({ status }: { status: DueStatus }) {
  const meta = BADGE_META[status];
  return <span className={meta.className}>{meta.label}</span>;
}
