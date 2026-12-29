import { CustomerStatusLookup } from "@/components/CustomerStatusLookup";

export default function CustomerStatusPage() {
  return (
    <main className="status-shell">
      <section className="status-card" aria-labelledby="status-heading">
        <h1 id="status-heading" className="status-brand">
          PaperTrail order status
        </h1>
        <p className="status-intro">
          Enter your order reference and email address to check your progress.
        </p>
        <CustomerStatusLookup />
      </section>
    </main>
  );
}
