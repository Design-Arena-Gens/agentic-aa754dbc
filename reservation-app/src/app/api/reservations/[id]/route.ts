import { NextRequest, NextResponse } from "next/server";
import { cancelReservation } from "@/lib/reservationStore";

export const runtime = "nodejs";

export async function DELETE(_: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const reservation = cancelReservation(id);

  if (!reservation) {
    return NextResponse.json(
      {
        error: "NotFound",
        message: "Reservation not found.",
      },
      { status: 404 },
    );
  }

  return NextResponse.json({
    reservation,
  });
}
