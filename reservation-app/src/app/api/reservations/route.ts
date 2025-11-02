import { NextResponse } from "next/server";
import { z } from "zod";
import { createReservation, listReservations, restaurant } from "@/lib/reservationStore";

const reservationBodySchema = z.object({
  customerName: z.string().min(2, "Name is required"),
  email: z.string().email(),
  phone: z.string().min(7),
  partySize: z.coerce.number().int().min(1),
  date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be formatted as YYYY-MM-DD"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Time must be formatted as HH:mm"),
  occasion: z.string().max(100).optional().or(z.literal("")),
  note: z.string().max(280).optional().or(z.literal("")),
});

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const limitParam = searchParams.get("limit");
  const date = searchParams.get("date") ?? undefined;

  const limit = limitParam ? Math.min(Number(limitParam), 50) : undefined;
  const reservations = listReservations({ limit, date });

  return NextResponse.json({
    reservations,
    restaurant,
    meta: {
      total: reservations.length,
    },
  });
}

export async function POST(request: Request) {
  const payload = await request.json();
  const parsed = reservationBodySchema.safeParse(payload);

  if (!parsed.success) {
    return NextResponse.json(
      {
        error: "ValidationError",
        details: parsed.error.flatten().fieldErrors,
      },
      { status: 400 },
    );
  }

  try {
    const reservation = createReservation({
      ...parsed.data,
      occasion: parsed.data.occasion || undefined,
      note: parsed.data.note || undefined,
    });

    return NextResponse.json(
      { reservation, restaurant },
      {
        status: 201,
      },
    );
  } catch (error) {
    return NextResponse.json(
      {
        error: "ReservationError",
        message: error instanceof Error ? error.message : "Unable to save reservation.",
      },
      { status: 409 },
    );
  }
}
