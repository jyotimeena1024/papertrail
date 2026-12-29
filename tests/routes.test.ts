import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { seedOrders } from "../prisma/seed";
import { POST as moveOrderRoute } from "@/app/api/orders/[reference]/moves/route";
import { POST as statusRoute } from "@/app/api/status/route";
import { TODAY } from "@/config";
import { disconnectAllDbs, getDb } from "@/server/db";

const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "papertrail-routes-"));
let dbCounter = 0;

function setupTempDb(): string {
  dbCounter += 1;
  const dbPath = path.join(tmpRoot, `test-${dbCounter}.db`);
  const dbUrl = `file:${dbPath}`;
  process.env.DATABASE_URL = dbUrl;

  const prismaCli = path.resolve(process.cwd(), "node_modules/prisma/build/index.js");
  execFileSync(process.execPath, [prismaCli, "migrate", "deploy"], {
    env: { ...process.env, DATABASE_URL: dbUrl },
    stdio: "pipe",
  });
  return dbUrl;
}

function jsonRequest(body: unknown): Request {
  return new Request("http://localhost/test", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });
}

describe("API route handlers against migrated SQLite", () => {
  beforeEach(async () => {
    await disconnectAllDbs();
    setupTempDb();
    await seedOrders(getDb());
  });

  afterAll(async () => {
    await disconnectAllDbs();
    delete process.env.DATABASE_URL;
    fs.rmSync(tmpRoot, { recursive: true, force: true });
  });

  it("validates move payloads and leaves DB unchanged on rejected moves", async () => {
    const badJson = await moveOrderRoute(jsonRequest("{bad"), {
      params: Promise.resolve({ reference: "PT-1003" }),
    });
    expect(badJson.status).toBe(400);

    const blankActor = await moveOrderRoute(
      jsonRequest({ action: "advance", actor: "   ", expectedStage: "RECEIVED" }),
      { params: Promise.resolve({ reference: "PT-1003" }) }
    );
    expect(blankActor.status).toBe(400);

    const blankHoldReason = await moveOrderRoute(
      jsonRequest({ action: "hold", actor: "Samira", reason: "  ", expectedStage: "RECEIVED" }),
      { params: Promise.resolve({ reference: "PT-1003" }) }
    );
    expect(blankHoldReason.status).toBe(400);

    const missingOrder = await moveOrderRoute(
      jsonRequest({ action: "advance", actor: "Samira", expectedStage: "RECEIVED" }),
      { params: Promise.resolve({ reference: "PT-9999" }) }
    );
    expect(missingOrder.status).toBe(404);

    // Delivered order cannot be moved (409) and history remains empty
    const deliveredMove = await moveOrderRoute(
      jsonRequest({ action: "advance", actor: "Samira", expectedStage: "DELIVERED" }),
      { params: Promise.resolve({ reference: "PT-1005" }) }
    );
    expect(deliveredMove.status).toBe(409);

    const db = getDb();
    const order = await db.order.findUniqueOrThrow({ where: { reference: "PT-1005" } });
    const historyCount = await db.orderHistory.count({ where: { orderReference: "PT-1005" } });
    expect(order.stage).toBe("DELIVERED");
    expect(historyCount).toBe(0);
  });

  it("writes one history row on success and blocks concurrent stale expectedStage", async () => {
    const [resA, resB] = await Promise.all([
      moveOrderRoute(
        jsonRequest({ action: "advance", actor: "Samira", expectedStage: "RECEIVED" }),
        { params: Promise.resolve({ reference: "PT-1003" }) }
      ),
      moveOrderRoute(
        jsonRequest({ action: "advance", actor: "Tariq", expectedStage: "RECEIVED" }),
        { params: Promise.resolve({ reference: "PT-1003" }) }
      ),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([200, 409]);

    const db = getDb();
    const updated = await db.order.findUniqueOrThrow({
      where: { reference: "PT-1003" },
      include: { history: true },
    });
    expect(updated.stage).toBe("DOCS_CHECKED");
    expect(updated.stageSince).toBe(TODAY);
    expect(updated.history).toHaveLength(1);
    expect(updated.history[0].fromStage).toBe("RECEIVED");
    expect(updated.history[0].toStage).toBe("DOCS_CHECKED");
  });

  it("holds an order and releases it to the stage it left, recording both", async () => {
    const move = (body: object) =>
      moveOrderRoute(jsonRequest({ actor: "Samira", ...body }), {
        params: Promise.resolve({ reference: "PT-1002" }),
      });

    await move({ action: "hold", reason: "Missing signature", expectedStage: "DOCS_CHECKED" });
    const skipped = await move({ action: "advance", expectedStage: "ON_HOLD" });
    expect(skipped.status).toBe(409);
    const released = await move({ action: "release", expectedStage: "ON_HOLD" });
    expect(released.status).toBe(200);

    const order = await getDb().order.findUniqueOrThrow({
      where: { reference: "PT-1002" },
      include: { history: { orderBy: { id: "asc" } } },
    });
    expect(order).toMatchObject({ stage: "DOCS_CHECKED", heldFrom: null, holdReason: null });
    expect(order.history.map((h) => [h.action, h.fromStage, h.toStage, h.reason])).toEqual([
      ["hold", "DOCS_CHECKED", "ON_HOLD", "Missing signature"],
      ["release", "ON_HOLD", "DOCS_CHECKED", null],
    ]);
  });

  it("handles customer lookup with messy email, identical 404s, and safe JSON keys", async () => {
    const okRes = await statusRoute(
      jsonRequest({ reference: " pt-1003 ", email: "  MEI.TANAKA@EXAMPLE.COM " })
    );
    expect(okRes.status).toBe(200);
    const okBody = (await okRes.json()) as Record<string, unknown>;
    expect(Object.keys(okBody).sort()).toEqual([
      "expectedDate",
      "isDelivered",
      "isOnHold",
      "progressStage",
      "reference",
      "service",
      "stage",
      "statusMessage",
    ]);

    // Held order must not leak holdReason or staff names
    const heldRes = await statusRoute(
      jsonRequest({ reference: "PT-1004", email: "lucas.pereira@example.com" })
    );
    expect(heldRes.status).toBe(200);
    const heldText = await heldRes.text();
    expect(heldText).not.toContain("Passport scan unreadable");
    expect(heldText.toLowerCase()).not.toContain("late");

    // Wrong reference and wrong email give identical 404 response
    const wrongRefRes = await statusRoute(
      jsonRequest({ reference: "PT-9999", email: "asha.menon@example.com" })
    );
    const wrongEmailRes = await statusRoute(
      jsonRequest({ reference: "PT-1001", email: "wrong@example.com" })
    );
    expect(wrongRefRes.status).toBe(404);
    expect(wrongEmailRes.status).toBe(404);
    expect(await wrongRefRes.json()).toEqual(await wrongEmailRes.json());

    // Wrong types -> 400
    const badTypeRes = await statusRoute(jsonRequest({ reference: 123, email: null }));
    expect(badTypeRes.status).toBe(400);
  });
});
