"use client";

import { useState, type FormEvent } from "react";
import type { CustomerView } from "@/domain/customer";
import { formatDisplayDate } from "@/domain/dates";
import { ACTIVE_STAGES, STAGE_LABELS } from "@/domain/orders";

export function CustomerStatusLookup() {
  const [reference, setReference] = useState("");
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CustomerView | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    setResult(null);

    if (!reference.trim() || !email.trim()) {
      setError("Enter both your order reference and email address.");
      return;
    }

    setLoading(true);
    try {
      const response = await fetch("/api/status", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reference, email }),
      });

      const payload = (await response.json().catch(() => null)) as
        | CustomerView
        | { error?: string }
        | null;

      if (!response.ok) {
        setError(
          (payload && "error" in payload && payload.error) ||
            "We could not find an order matching those details."
        );
        return;
      }

      setResult(payload as CustomerView);
    } catch {
      setError("Unable to check your order right now. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const progressIndex = result
    ? ACTIVE_STAGES.indexOf(result.progressStage)
    : -1;

  return (
    <>
      <form className="status-form" onSubmit={handleSubmit} noValidate>
        <div className="field">
          <label htmlFor="status-reference">Order reference</label>
          <input
            id="status-reference"
            name="reference"
            type="text"
            value={reference}
            onChange={(e) => setReference(e.target.value)}
            placeholder="e.g. PT-1004"
            autoComplete="off"
            disabled={loading}
          />
        </div>
        <div className="field">
          <label htmlFor="status-email">Email address</label>
          <input
            id="status-email"
            name="email"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="you@example.com"
            autoComplete="email"
            disabled={loading}
          />
        </div>
        <div>
          <button type="submit" className="btn" disabled={loading}>
            {loading ? "Checking..." : "Check order status"}
          </button>
        </div>
      </form>

      <div aria-live="polite">
        {error && <p className="error-banner">{error}</p>}
      </div>

      {result && (
        <section className="status-result" aria-label="Order status summary">
          <div className="status-summary-head">
            <h2 className="tabular">
              {result.reference} ({result.service})
            </h2>
            {result.isOnHold && <span className="badge badge-hold">Paused</span>}
          </div>

          <p className="status-message">{result.statusMessage}</p>

          <ol className="progress-steps" aria-label="Order progress">
            {ACTIVE_STAGES.map((stage, index) => {
              const isCurrent = index === progressIndex;
              const isComplete = index < progressIndex;
              const cls = [
                "progress-step",
                isComplete ? "is-complete" : "",
                isCurrent && !result.isOnHold ? "is-current" : "",
                isCurrent && result.isOnHold ? "is-paused" : "",
              ]
                .filter(Boolean)
                .join(" ");

              return (
                <li key={stage} className={cls}>
                  {STAGE_LABELS[stage]}
                  {isCurrent && result.isOnHold ? " (paused)" : ""}
                </li>
              );
            })}
          </ol>

          {result.expectedDate && (
            <div className="expected-box">
              Expected completion date:{" "}
              <strong className="tabular">
                {formatDisplayDate(result.expectedDate)}
              </strong>
            </div>
          )}
        </section>
      )}
    </>
  );
}
