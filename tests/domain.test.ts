import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { PICK_LIMIT, TODAY } from "@/config";
import { normaliseEmail, normaliseReference, toCustomerView } from "@/domain/customer";
import { addWorkingDays, workingDaysBetween } from "@/domain/dates";
import {
  dueDate,
  dueStatus,
  findDuplicateReferences,
  planMove,
  RuleError,
  type OrderRecord,
} from "@/domain/orders";
import { pickOrders } from "@/domain/picks";

function loadSampleOrders(): OrderRecord[] {
  const raw = JSON.parse(
    fs.readFileSync(path.resolve(process.cwd(), "prisma", "orders.json"), "utf8")
  ) as OrderRecord[];
  return raw;
}

describe("working days and sample due dates", () => {
  it("skips weekends when received on a Saturday", () => {
    expect(addWorkingDays("2027-01-02", 1)).toBe("2027-01-04");
    expect(addWorkingDays("2027-01-02", 10)).toBe("2027-01-15");
  });

  it("crosses weekends accurately and matches workingDaysBetween", () => {
    expect(addWorkingDays("2027-01-08", 2)).toBe("2027-01-12");
    expect(workingDaysBetween("2027-01-07", "2027-01-11")).toBe(2);
    expect(workingDaysBetween("2027-01-11", "2027-01-07")).toBe(-2);
  });

  it("computes expected due dates for all 12 sample orders", () => {
    const orders = loadSampleOrders();
    const byRef = new Map(orders.map((o) => [o.reference, dueDate(o)]));

    expect(byRef.get("PT-1001")).toBe("2027-01-07");
    expect(byRef.get("PT-1002")).toBe("2027-01-11");
    expect(byRef.get("PT-1003")).toBe("2027-01-12");
    expect(byRef.get("PT-1004")).toBe("2027-01-18");
    expect(byRef.get("PT-1005")).toBe("2026-12-30");
    expect(byRef.get("PT-1006")).toBe("2027-01-15");
    expect(byRef.get("PT-1007")).toBe("2027-01-13");
    expect(byRef.get("PT-1008")).toBe("2027-01-13");
    expect(byRef.get("PT-1009")).toBe("2027-01-06");
    expect(byRef.get("PT-1010")).toBe("2027-01-08");
    expect(byRef.get("PT-1011")).toBe("2027-01-22");
    expect(byRef.get("PT-1012")).toBe("2027-01-08");
  });
});

describe("dueStatus boundaries", () => {
  it("classifies due yesterday, today, +2 working days, +3 working days", () => {
    // FINGERPRINT target = 3 working days. With TODAY = 2027-01-11 (Mon):
    // due 2027-01-08 (Fri, received 2027-01-05) -> LATE
    // due 2027-01-11 (Mon, received 2027-01-06) -> AT_RISK
    // due 2027-01-13 (Wed, received 2027-01-08) -> AT_RISK (+2 working days)
    // due 2027-01-14 (Thu, received 2027-01-11) -> ON_TRACK (+3 working days)
    expect(
      dueStatus({ stage: "RECEIVED", service: "FINGERPRINT", receivedOn: "2027-01-05" }, TODAY)
    ).toBe("LATE");
    expect(
      dueStatus({ stage: "RECEIVED", service: "FINGERPRINT", receivedOn: "2027-01-06" }, TODAY)
    ).toBe("AT_RISK");
    expect(
      dueStatus({ stage: "RECEIVED", service: "FINGERPRINT", receivedOn: "2027-01-08" }, TODAY)
    ).toBe("AT_RISK");
    expect(
      dueStatus({ stage: "RECEIVED", service: "FINGERPRINT", receivedOn: "2027-01-11" }, TODAY)
    ).toBe("ON_TRACK");
  });

  it("never marks delivered orders as late and still marks held orders late", () => {
    expect(
      dueStatus({ stage: "DELIVERED", service: "APOSTILLE", receivedOn: "2026-12-21" }, TODAY)
    ).toBe("DONE");
    expect(
      dueStatus({ stage: "ON_HOLD", service: "POLICE_CERT", receivedOn: "2026-12-23" }, TODAY)
    ).toBe("LATE");
  });
});

describe("stage move rules", () => {
  it("advances each active stage by exactly one step", () => {
    expect(planMove({ stage: "RECEIVED", heldFrom: null }, "advance").stage).toBe("DOCS_CHECKED");
    expect(planMove({ stage: "DOCS_CHECKED", heldFrom: null }, "advance").stage).toBe("SUBMITTED");
    expect(planMove({ stage: "SUBMITTED", heldFrom: null }, "advance").stage).toBe("ISSUED");
    expect(planMove({ stage: "ISSUED", heldFrom: null }, "advance").stage).toBe("DELIVERED");
  });

  it("rejects moves from DELIVERED and invalid moves on ON_HOLD", () => {
    expect(() => planMove({ stage: "DELIVERED", heldFrom: null }, "advance")).toThrow(RuleError);
    expect(() => planMove({ stage: "DELIVERED", heldFrom: null }, "hold", "reason")).toThrow(RuleError);
    expect(() => planMove({ stage: "ON_HOLD", heldFrom: "RECEIVED" }, "advance")).toThrow(RuleError);
    expect(() => planMove({ stage: "ON_HOLD", heldFrom: "RECEIVED" }, "hold", "again")).toThrow(RuleError);
  });

  it("requires a non-blank hold reason and releases back to heldFrom", () => {
    expect(() => planMove({ stage: "RECEIVED", heldFrom: null }, "hold", "   ")).toThrow(RuleError);

    const held = planMove({ stage: "DOCS_CHECKED", heldFrom: null }, "hold", "  Missing ID  ");
    expect(held).toEqual({
      stage: "ON_HOLD",
      heldFrom: "DOCS_CHECKED",
      holdReason: "Missing ID",
    });

    const released = planMove({ stage: "ON_HOLD", heldFrom: "DOCS_CHECKED" }, "release");
    expect(released).toEqual({
      stage: "DOCS_CHECKED",
      heldFrom: null,
      holdReason: null,
    });
  });
});

describe("daily pick list", () => {
  it("orders the 12 sample orders as expected and excludes delivered", () => {
    const orders = loadSampleOrders();
    const picks = pickOrders(orders, TODAY, PICK_LIMIT);

    expect(picks.map((p) => p.order.reference)).toEqual([
      "PT-1009",
      "PT-1001",
      "PT-1010",
      "PT-1012",
      "PT-1002",
      "PT-1003",
      "PT-1007",
      "PT-1008",
      "PT-1011",
      "PT-1006",
    ]);
    expect(picks.every((p) => p.order.stage !== "DELIVERED")).toBe(true);
    for (const pick of picks) {
      expect(pick.reason.toLowerCase()).toMatch(/due date|needed-by date/);
      expect(pick.nextStep.length).toBeGreaterThan(0);
    }
  });

  it("words the deadline correctly across a weekend", () => {
    const order: OrderRecord = {
      ...loadSampleOrders().find((o) => o.reference === "PT-1011")!,
      neededBy: "2027-01-11",
    };
    const reasonOn = (day: string, neededBy = order.neededBy) =>
      pickOrders([{ ...order, neededBy }], day)[0].reason;

    expect(reasonOn("2027-01-08")).toBe("Customer's needed-by date is 1 working day away.");
    expect(reasonOn("2027-01-11")).toBe("Customer's needed-by date is today.");
    expect(reasonOn("2027-01-12")).toBe("Customer's needed-by date passed 1 working day ago.");
    expect(reasonOn("2027-01-08", "2027-01-09")).toBe(
      "Customer's needed-by date is before the next working day."
    );
  });

  it("puts submitted orders with distant deadlines below actionable orders and respects limit", () => {
    const orders = loadSampleOrders();
    const limited = pickOrders(orders, TODAY, 3);
    expect(limited).toHaveLength(3);
    expect(limited.map((p) => p.order.reference)).toEqual(["PT-1009", "PT-1001", "PT-1010"]);
  });

  it("flags possible duplicates among undelivered orders", () => {
    const orders = loadSampleOrders();
    const dups = findDuplicateReferences(orders);
    expect(dups.get("PT-1007")).toEqual(["PT-1008"]);
    expect(dups.get("PT-1008")).toEqual(["PT-1007"]);
    expect(dups.size).toBe(2);
  });
});

describe("customer view domain helper", () => {
  it("normalises emails and references and strips private fields", () => {
    expect(normaliseEmail("  Mei.Tanaka@Example.com ")).toBe("mei.tanaka@example.com");
    expect(normaliseReference(" pt-1003 ")).toBe("PT-1003");

    const orders = loadSampleOrders();
    const heldOrder = orders.find((o) => o.reference === "PT-1004")!;
    const view = toCustomerView(heldOrder, TODAY);

    expect(Object.keys(view).sort()).toEqual([
      "expectedDate",
      "isDelivered",
      "isOnHold",
      "progressStage",
      "reference",
      "service",
      "stage",
      "statusMessage",
    ]);
    expect(view.progressStage).toBe("RECEIVED");
    expect(view.isOnHold).toBe(true);
    expect(view.statusMessage).not.toContain("Passport scan unreadable");
    expect(view.statusMessage.toLowerCase()).not.toContain("late");
    expect(view.statusMessage.toLowerCase()).toContain("paused");

    const overdueOrder = orders.find((o) => o.reference === "PT-1001")!;
    const overdue = toCustomerView(overdueOrder, TODAY);
    expect(overdue.expectedDate).toBeNull();
    expect(overdue.statusMessage).toContain("We expected to finish by 7 Jan 2027");

    const deliveredOrder = orders.find((o) => o.reference === "PT-1005")!;
    expect(toCustomerView(deliveredOrder, TODAY).expectedDate).toBeNull();
  });
});
