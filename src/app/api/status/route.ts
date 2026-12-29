import { NextResponse } from "next/server";
import { findForCustomer } from "@/server/orders";

export async function POST(request: Request) {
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

  const { reference, email } = body as Record<string, unknown>;
  if (
    typeof reference !== "string" ||
    typeof email !== "string" ||
    !reference.trim() ||
    !email.trim()
  ) {
    return NextResponse.json(
      { error: "Both order reference and email address are required." },
      { status: 400 }
    );
  }

  const view = await findForCustomer(reference, email);
  if (!view) {
    return NextResponse.json(
      {
        error:
          "No order matched that reference and email address. Check both and try again.",
      },
      { status: 404 }
    );
  }

  return NextResponse.json(view, { status: 200 });
}
