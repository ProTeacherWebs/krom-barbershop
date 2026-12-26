import { NextRequest, NextResponse } from "next/server";
import { BookingSource } from "@prisma/client";
import { z } from "zod";
import {
  BookingConflictError,
  BookingNotFoundError,
  BookingValidationError,
  createBooking,
} from "@/lib/booking-service";
import { getAvailableSlots } from "@/lib/slots";

const createBookingSchema = z.object({
  serviceId: z.string().optional(),
  serviceSlug: z.string().optional(),
  barberId: z.string().optional(),
  barberSlug: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Некорректная дата"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Некорректное время"),
  clientName: z.string().trim().min(2, "Укажите имя (минимум 2 символа)").max(80),
  clientPhone: z.string().min(9, "Укажите корректный телефон"),
  clientComment: z.string().max(400).optional(),
  source: z.nativeEnum(BookingSource).optional(),
});

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Некорректный формат запроса" },
      { status: 400 }
    );
  }

  const parsed = createBookingSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Проверьте заполненные поля" },
      { status: 400 }
    );
  }

  const input = parsed.data;
  if (!input.serviceId && !input.serviceSlug) {
    return NextResponse.json({ error: "Выберите услугу" }, { status: 400 });
  }

  try {
    const result = await createBooking({
      serviceId: input.serviceId,
      serviceSlug: input.serviceSlug,
      barberId: input.barberId,
      barberSlug: input.barberSlug,
      dateIso: input.date,
      time: input.time,
      clientName: input.clientName,
      clientPhone: input.clientPhone,
      clientComment: input.clientComment,
      source: input.source ?? BookingSource.WEB,
    });

    return NextResponse.json(result, { status: 201 });
  } catch (err) {
    if (err instanceof BookingConflictError) {
      const fresh = await getAvailableSlots({
        dateIso: input.date,
        serviceId: input.serviceId,
        serviceSlug: input.serviceSlug,
        barberId: input.barberId,
        barberSlug: input.barberSlug,
      }).catch(() => null);

      return NextResponse.json(
        {
          error: err.message,
          code: err.code,
          slots: fresh?.slots ?? [],
        },
        { status: 409 }
      );
    }

    if (err instanceof BookingValidationError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 400 }
      );
    }

    if (err instanceof BookingNotFoundError) {
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status: 404 }
      );
    }

    console.error("POST /api/bookings error:", err);
    return NextResponse.json(
      { error: "Не удалось создать запись. Попробуйте ещё раз." },
      { status: 500 }
    );
  }
}
