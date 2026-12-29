import Link from "next/link";
import { TODAY } from "@/config";
import { formatDisplayDate } from "@/domain/dates";

export const dynamic = "force-dynamic";

export default function OpsLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <>
      <header className="ops-header">
        <div className="ops-header-inner">
          <div className="ops-nav-group">
            <Link href="/" className="ops-brand">
              PaperTrail
            </Link>
            <nav aria-label="Operations" className="ops-nav">
              <Link href="/">All orders</Link>
              <Link href="/today">Today&apos;s pick list</Link>
            </nav>
          </div>
          <div className="ops-today tabular">
            Working date: {formatDisplayDate(TODAY)}
          </div>
        </div>
      </header>
      <main className="ops-main">{children}</main>
    </>
  );
}
