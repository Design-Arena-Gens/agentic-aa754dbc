import { NextResponse } from "next/server";
import { z } from "zod";
import { getAvailability, restaurant } from "@/lib/reservationStore";

const querySchema = z.object({
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be formatted as YYYY-MM-DD"),
  partySize: z.coerce.number().int().min(1),
});

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const date = searchParams.get("date") ?? "";
  const partySizeParam = searchParams.get("partySize") ?? "";

  const parsed = querySchema.safeParse({
    date,
    partySize: partySizeParam,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: "ValidationError", details: parsed.error.flatten().fieldErrors },
      { status: 400 },
    );
  }

  try {
    const slots = getAvailability(parsed.data.date, parsed.data.partySize);

    return NextResponse.json({
      slots,
      restaurant,
      meta: { total: slots.length },
    });
  } catch (error) {
    return NextResponse.json(
      {
        error: "AvailabilityError",
        message: error instanceof Error ? error.message : "Unable to load availability.",
      },
      { status: 500 },
    );
  }
}
