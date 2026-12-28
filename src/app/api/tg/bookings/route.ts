import { NextRequest, NextResponse } from "next/server";
import { BookingSource } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { BookingConflictError, createBooking } from "@/lib/booking-service";
import {
  createPaycomInvoiceLink,
  isPaycomConfigured,
  sendPaycomInvoiceToChat,
} from "@/lib/payments";
import { getAvailableSlots } from "@/lib/slots";
import { requireTelegramUser } from "@/lib/telegram-auth";

export const dynamic = "force-dynamic";

const createTgBookingSchema = z.object({
  serviceId: z.string().min(1, "Выберите услугу"),
  barberId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Некорректная дата"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Некорректное время"),
  clientName: z.string().trim().min(2, "Укажите имя").max(80),
  clientPhone: z.string().min(9, "Укажите телефон"),
  clientComment: z.string().max(400).optional(),
  paymentMethod: z.enum(["ON_SITE", "PAYCOM"]).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const tgUser = requireTelegramUser(req);
    const tgId = String(tgUser.id);

    const bookings = await prisma.booking.findMany({
      where: {
        client: {
          OR: [{ telegramUserId: tgId }, { telegramChatId: tgId }],
        },
      },
      orderBy: { startsAt: "desc" },
      take: 30,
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
      },
    });

    return NextResponse.json({
      bookings: bookings.map((b) => ({
        id: b.id,
        publicToken: b.publicToken,
        status: b.status,
        startsAt: b.startsAt.toISOString(),
        endsAt: b.endsAt.toISOString(),
        priceUzs: b.priceUzs,
        durationMin: b.durationMin,
        clientComment: b.clientComment,
        paymentStatus: b.paymentStatus,
        paymentProvider: b.paymentProvider,
        paymentAmountUzs: b.paymentAmountUzs,
        paidAt: b.paidAt?.toISOString() ?? null,
        expiresAt: b.expiresAt?.toISOString() ?? null,
        barber: b.barber,
        service: b.service,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    const tgUser = requireTelegramUser(req);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Некорректный формат запроса" },
        { status: 400 }
      );
    }

    const parsed = createTgBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля формы" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    const tgId = String(tgUser.id);

    try {
      const usePaycom = input.paymentMethod === "PAYCOM" && isPaycomConfigured();
      const result = await createBooking({
        serviceId: input.serviceId,
        barberId: input.barberId || undefined,
        dateIso: input.date,
        time: input.time,
        clientName: input.clientName,
        clientPhone: input.clientPhone,
        clientComment: input.clientComment,
        source: BookingSource.TELEGRAM,
        telegramUserId: tgId,
        telegramChatId: tgId,
        telegramUsername: tgUser.username,
        paymentMethod: usePaycom ? "PAYCOM" : "ON_SITE",
      });

      let invoiceLink: string | null = null;
      if (usePaycom) {
        invoiceLink = await createPaycomInvoiceLink(result.booking.id);
        if (!invoiceLink) {
          await sendPaycomInvoiceToChat({
            chatId: tgId,
            bookingId: result.booking.id,
          }).catch(() => {});
        }
      }

      return NextResponse.json(
        {
          ...result,
          paymentRequired: usePaycom,
          invoiceLink,
        },
        { status: 201 }
      );
    } catch (err) {
      if (err instanceof BookingConflictError) {
        const fresh = await getAvailableSlots({
          dateIso: input.date,
          serviceId: input.serviceId,
          barberId: input.barberId || undefined,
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
