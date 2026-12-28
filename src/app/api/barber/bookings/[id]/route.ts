import { NextRequest, NextResponse } from "next/server";
import { BookingStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";
import { sendReviewRequest } from "@/lib/telegram-notifications";

const patchSchema = z.object({
  status: z.enum(["COMPLETED", "NO_SHOW"]),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { barberId } = await requireBarberContext();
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
        { error: "Допустимые статусы для мастера: Выполнена или Неявка" },
        { status: 400 }
      );
    }

    const booking = await prisma.booking.findUnique({
      where: { id },
      select: { id: true, barberId: true, status: true },
    });

    if (!booking || booking.barberId !== barberId) {
      return NextResponse.json({ error: "Запись не найдена" }, { status: 404 });
    }

    if (booking.status === BookingStatus.CANCELLED) {
      return NextResponse.json(
        { error: "Нельзя изменить статус отменённой записи" },
        { status: 400 }
      );
    }

    const nextStatus = parsed.data.status;
    const updated = await prisma.booking.update({
      where: { id },
      data: {
        status: nextStatus,
        completedAt: nextStatus === "COMPLETED" ? new Date() : null,
      },
      include: {
        service: { select: { id: true, name: true, durationMin: true, priceUzs: true } },
        client: { select: { id: true, name: true, phone: true } },
      },
    });

    if (nextStatus === "COMPLETED") {
      void sendReviewRequest(updated.id).catch(() => {});
    }

    return NextResponse.json({
      booking: {
        ...updated,
        startsAt: updated.startsAt.toISOString(),
        endsAt: updated.endsAt.toISOString(),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
