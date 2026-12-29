import Link from "next/link";

export default function OrderNotFound() {
  return (
    <div className="empty-state">
      <h1>Order not found</h1>
      <p>No order exists with that reference.</p>
      <Link href="/">Return to all orders</Link>
    </div>
  );
}
