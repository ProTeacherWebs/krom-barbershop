import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import {
  BookingConflictError,
  cancelBooking,
  rescheduleBooking,
} from "@/lib/booking-service";
import { getAvailableSlots } from "@/lib/slots";
import { requireTelegramUser } from "@/lib/telegram-auth";

const patchSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("cancel") }),
  z.object({
    action: z.literal("reschedule"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    time: z.string().regex(/^\d{2}:\d{2}$/),
    barberId: z.string().optional(),
  }),
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const tgUser = requireTelegramUser(req);
    const tgId = String(tgUser.id);
    const { id } = await context.params;

    const existing = await prisma.booking.findUnique({
      where: { id },
      include: { client: { select: { telegramUserId: true, telegramChatId: true } } },
    });
    if (
      !existing ||
      (existing.client.telegramUserId !== tgId &&
        existing.client.telegramChatId !== tgId)
    ) {
      return NextResponse.json({ error: "Запись не найдена" }, { status: 404 });
    }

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

    if (parsed.data.action === "cancel") {
      const booking = await cancelBooking(id);
      return NextResponse.json({ booking });
    }

    try {
      const booking = await rescheduleBooking({
        bookingId: id,
        dateIso: parsed.data.date,
        time: parsed.data.time,
        barberId: parsed.data.barberId,
      });
      return NextResponse.json({ booking });
    } catch (err) {
      if (err instanceof BookingConflictError) {
        const fresh = await getAvailableSlots({
          dateIso: parsed.data.date,
          barberId: parsed.data.barberId ?? existing.barberId,
          serviceId: existing.serviceId,
        }).catch(() => null);
        return NextResponse.json(
          { error: err.message, code: err.code, slots: fresh?.slots ?? [] },
          { status: 409 }
        );
      }
      throw err;
    }
  } catch (err) {
    return handleApiError(err);
  }
}
