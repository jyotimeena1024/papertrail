"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  nextStageFor,
  STAGE_LABELS,
  validActions,
  type HoldableStage,
  type MoveAction,
  type Stage,
} from "@/domain/orders";

const ACTOR_STORAGE_KEY = "papertrail.actor";

interface MoveControlsProps {
  reference: string;
  currentStage: Stage;
  heldFrom: HoldableStage | null;
}

export function MoveControls({
  reference,
  currentStage,
  heldFrom,
}: MoveControlsProps) {
  const router = useRouter();
  const [actor, setActor] = useState("");
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(ACTOR_STORAGE_KEY);
      if (saved) setActor(saved);
    } catch {
      // Ignore storage errors in restricted environments.
    }
  }, []);

  function updateActor(value: string) {
    setActor(value);
    try {
      window.localStorage.setItem(ACTOR_STORAGE_KEY, value);
    } catch {
      // Ignore storage errors.
    }
  }

  async function submitMove(action: MoveAction) {
    setError(null);
    if (!actor.trim()) {
      setError("Enter your name before recording a move.");
      return;
    }
    if (action === "hold" && !reason.trim()) {
      setError("Enter a reason before putting an order on hold.");
      return;
    }

    setSubmitting(true);
    try {
      const response = await fetch(
        `/api/orders/${encodeURIComponent(reference)}/moves`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action,
            actor: actor.trim(),
            reason: action === "hold" ? reason.trim() : null,
            expectedStage: currentStage,
          }),
        }
      );

      if (!response.ok) {
        const data = (await response.json().catch(() => null)) as
          | { error?: string }
          | null;
        setError(data?.error ?? "Could not record that move.");
        return;
      }

      if (action === "hold") {
        setReason("");
      }
      router.refresh();
    } catch {
      setError("Network error while recording the move. Try again.");
    } finally {
      setSubmitting(false);
    }
  }

  const actions = validActions(currentStage);
  const nextStage = nextStageFor(currentStage);

  if (actions.length === 0) {
    return (
      <section className="panel" aria-labelledby="move-heading">
        <h2 id="move-heading">Stage moves</h2>
        <p className="page-meta">
          This order is delivered. No further stage moves are available.
        </p>
      </section>
    );
  }

  return (
    <section className="panel" aria-labelledby="move-heading">
      <h2 id="move-heading">Stage moves</h2>
      <div className="move-stack">
        <div className="field">
          <label htmlFor="move-actor">Your name</label>
          <input
            id="move-actor"
            type="text"
            maxLength={80}
            value={actor}
            onChange={(e) => updateActor(e.target.value)}
            placeholder="e.g. Samira Patel"
            disabled={submitting}
          />
        </div>

        {actions.includes("advance") && nextStage && (
          <div>
            <button
              type="button"
              className="btn"
              disabled={submitting}
              onClick={() => submitMove("advance")}
            >
              Advance to {STAGE_LABELS[nextStage]}
            </button>
          </div>
        )}

        {actions.includes("release") && heldFrom && (
          <div>
            <button
              type="button"
              className="btn"
              disabled={submitting}
              onClick={() => submitMove("release")}
            >
              Release to {STAGE_LABELS[heldFrom]}
            </button>
          </div>
        )}

        {actions.includes("hold") && (
          <div className="hold-box">
            <div className="field">
              <label htmlFor="hold-reason">Reason for hold</label>
              <textarea
                id="hold-reason"
                rows={2}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder="Explain what is needed before work can continue"
                disabled={submitting}
              />
            </div>
            <div>
              <button
                type="button"
                className="btn btn-secondary"
                disabled={submitting}
                onClick={() => submitMove("hold")}
              >
                Put on hold
              </button>
            </div>
          </div>
        )}

        <div aria-live="polite">
          {error && <p className="error-banner">{error}</p>}
        </div>
      </div>
    </section>
  );
}
