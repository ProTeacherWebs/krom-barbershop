import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import {
  BookingConflictError,
  BookingNotFoundError,
  BookingValidationError,
  cancelBooking,
  rescheduleBooking,
} from "@/lib/booking-service";
import { getAvailableSlots } from "@/lib/slots";

const patchSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("cancel"),
  }),
  z.object({
    action: z.literal("reschedule"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    barberId: z.string().optional(),
  }),
]);

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  const booking = await prisma.booking.findFirst({
    where: { OR: [{ id }, { publicToken: id }] },
    include: {
      barber: { select: { id: true, slug: true, name: true, grade: true } },
      service: {
        select: {
          id: true,
          slug: true,
          name: true,
          durationMin: true,
          priceUzs: true,
        },
      },
      client: { select: { id: true, name: true, phone: true } },
    },
  });

  if (!booking) {
    return NextResponse.json({ error: "Запись не найдена" }, { status: 404 });
  }

  return NextResponse.json({ booking });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Некорректный формат запроса" },
      { status: 400 }
    );
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Некорректные данные" },
      { status: 400 }
    );
  }

  try {
    if (parsed.data.action === "cancel") {
      const booking = await cancelBooking(id);
      return NextResponse.json({ booking });
    }

    const booking = await rescheduleBooking({
      bookingId: id,
      dateIso: parsed.data.date,
      time: parsed.data.time,
      barberId: parsed.data.barberId,
    });
    return NextResponse.json({ booking });
  } catch (err) {
    if (err instanceof BookingConflictError) {
      const fresh =
        parsed.data.action === "reschedule"
          ? await getAvailableSlots({
              dateIso: parsed.data.date,
              barberId: parsed.data.barberId,
            }).catch(() => null)
          : null;
      return NextResponse.json(
        { error: err.message, code: err.code, slots: fresh?.slots ?? [] },
        { status: 409 }
      );
    }
    if (err instanceof BookingValidationError) {
      return NextResponse.json({ error: err.message }, { status: 400 });
    }
    if (err instanceof BookingNotFoundError) {
      return NextResponse.json({ error: err.message }, { status: 404 });
    }

    console.error("PATCH /api/bookings/[id] error:", err);
    return NextResponse.json(
      { error: "Не удалось обновить запись" },
      { status: 500 }
    );
  }
}
