import { NextRequest, NextResponse } from "next/server";
import { BookingStatus, PaymentStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";
import {
  BookingConflictError,
  isExclusionConstraintError,
  rescheduleBooking,
} from "@/lib/booking-service";
import { getAvailableSlots } from "@/lib/slots";
import {
  notifyBookingCancelled,
  sendReviewRequest,
} from "@/lib/telegram-notifications";

const patchBookingSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("set_status"),
    status: z.nativeEnum(BookingStatus),
  }),
  z.object({
    action: z.literal("reschedule"),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Некорректная дата"),
    time: z.string().regex(/^\d{2}:\d{2}$/, "Некорректное время"),
    barberId: z.string().optional(),
  }),
  z.object({
    action: z.literal("update_comment"),
    clientComment: z.string().max(400),
  }),
  z.object({
    action: z.literal("set_payment_status"),
    paymentStatus: z.nativeEnum(PaymentStatus),
  }),
]);

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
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

    const parsed = patchBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Некорректные данные" },
        { status: 400 }
      );
    }

    if (parsed.data.action === "set_status") {
      const nextStatus = parsed.data.status;
      try {
        const updated = await prisma.booking.update({
          where: { id },
          data: {
            status: nextStatus,
            completedAt: nextStatus === BookingStatus.COMPLETED ? new Date() : null,
            cancelledAt: nextStatus === BookingStatus.CANCELLED ? new Date() : null,
          },
          include: {
            barber: { select: { id: true, name: true, slug: true, grade: true } },
            service: {
              select: {
                id: true,
                name: true,
                slug: true,
                durationMin: true,
                priceUzs: true,
              },
            },
            client: { select: { id: true, name: true, phone: true } },
          },
        });

        if (nextStatus === BookingStatus.CANCELLED) {
          void notifyBookingCancelled(updated.id).catch(() => {});
        } else if (nextStatus === BookingStatus.COMPLETED) {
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
        if (isExclusionConstraintError(err)) {
          return NextResponse.json(
            {
              error:
                "Нельзя восстановить запись: выбранный слот уже занят другой активной записью.",
            },
            { status: 409 }
          );
        }
        throw err;
      }
    }

    if (parsed.data.action === "set_payment_status") {
      const nextPay = parsed.data.paymentStatus;
      const updated = await prisma.booking.update({
        where: { id },
        data: {
          paymentStatus: nextPay,
          paidAt: nextPay === PaymentStatus.PAID ? new Date() : undefined,
        },
        include: {
          barber: { select: { id: true, name: true, slug: true, grade: true } },
          service: {
            select: {
              id: true,
              name: true,
              slug: true,
              durationMin: true,
              priceUzs: true,
            },
          },
          client: { select: { id: true, name: true, phone: true } },
        },
      });
      return NextResponse.json({
        booking: {
          ...updated,
          startsAt: updated.startsAt.toISOString(),
          endsAt: updated.endsAt.toISOString(),
        },
      });
    }

    if (parsed.data.action === "update_comment") {
      const updated = await prisma.booking.update({
        where: { id },
        data: { clientComment: parsed.data.clientComment.trim() || null },
        include: {
          barber: { select: { id: true, name: true, slug: true, grade: true } },
          service: {
            select: {
              id: true,
              name: true,
              slug: true,
              durationMin: true,
              priceUzs: true,
            },
          },
          client: { select: { id: true, name: true, phone: true } },
        },
      });
      return NextResponse.json({
        booking: {
          ...updated,
          startsAt: updated.startsAt.toISOString(),
          endsAt: updated.endsAt.toISOString(),
        },
      });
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
          barberId: parsed.data.barberId,
          minLeadMinutes: 0,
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
