import { NextResponse } from "next/server";
import { isMoveAction, isStage, RuleError } from "@/domain/orders";
import {
  ConflictError,
  moveOrder,
  NotFoundError,
  ValidationError,
} from "@/server/orders";

export async function POST(
  request: Request,
  context: { params: Promise<{ reference: string }> }
) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Request body must be valid JSON." },
      { status: 400 }
    );
  }

  if (typeof body !== "object" || body === null || Array.isArray(body)) {
    return NextResponse.json(
      { error: "Request body must be a JSON object." },
      { status: 400 }
    );
  }

  const record = body as Record<string, unknown>;
  const { action, actor, reason, expectedStage } = record;

  if (typeof action !== "string" || !isMoveAction(action)) {
    return NextResponse.json(
      { error: "Action must be advance, hold, or release." },
      { status: 400 }
    );
  }

  if (typeof expectedStage !== "string" || !isStage(expectedStage)) {
    return NextResponse.json(
      { error: "A valid expectedStage is required." },
      { status: 400 }
    );
  }

  if (typeof actor !== "string" || !actor.trim()) {
    return NextResponse.json(
      { error: "Your name is required." },
      { status: 400 }
    );
  }
  if (actor.trim().length > 80) {
    return NextResponse.json(
      { error: "Name must be 80 characters or fewer." },
      { status: 400 }
    );
  }

  if (reason !== undefined && reason !== null && typeof reason !== "string") {
    return NextResponse.json(
      { error: "Reason must be a string." },
      { status: 400 }
    );
  }
  if (typeof reason === "string" && reason.length > 500) {
    return NextResponse.json(
      { error: "Reason must be 500 characters or fewer." },
      { status: 400 }
    );
  }
  if (action === "hold" && (typeof reason !== "string" || !reason.trim())) {
    return NextResponse.json(
      { error: "A reason is required to put an order on hold." },
      { status: 400 }
    );
  }

  const { reference } = await context.params;

  try {
    const updated = await moveOrder({
      reference,
      action,
      actor,
      reason: typeof reason === "string" ? reason : null,
      expectedStage,
    });
    return NextResponse.json(updated, { status: 200 });
  } catch (error) {
    if (error instanceof ValidationError) {
      return NextResponse.json({ error: error.message }, { status: 400 });
    }
    if (error instanceof NotFoundError) {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof ConflictError || error instanceof RuleError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    throw error;
  }
}
