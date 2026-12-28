import { NextRequest, NextResponse } from "next/server";
import { BookingSource, BookingStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";
import { BookingConflictError, createBooking } from "@/lib/booking-service";
import { getAvailableSlots, parseTashkentDateTime } from "@/lib/slots";

export const dynamic = "force-dynamic";

const createAdminBookingSchema = z.object({
  serviceId: z.string().min(1, "Выберите услугу"),
  barberId: z.string().optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Некорректная дата"),
  time: z.string().regex(/^\d{2}:\d{2}$/, "Некорректное время"),
  clientName: z.string().trim().min(2, "Укажите имя клиента").max(80),
  clientPhone: z.string().min(9, "Укажите корректный телефон"),
  clientComment: z.string().max(400).optional(),
});

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const sp = req.nextUrl.searchParams;
    const from = sp.get("from");
    const to = sp.get("to");
    const barberId = sp.get("barberId") || undefined;
    const statusParam = sp.get("status");
    const sourceParam = sp.get("source");
    const q = sp.get("q")?.trim() || "";

    const status =
      statusParam && Object.values(BookingStatus).includes(statusParam as BookingStatus)
        ? (statusParam as BookingStatus)
        : undefined;
    const source =
      sourceParam && Object.values(BookingSource).includes(sourceParam as BookingSource)
        ? (sourceParam as BookingSource)
        : undefined;

    const startsAtFilter: { gte?: Date; lt?: Date } = {};
    if (from && /^\d{4}-\d{2}-\d{2}$/.test(from)) {
      startsAtFilter.gte = parseTashkentDateTime(from, "00:00");
    }
    if (to && /^\d{4}-\d{2}-\d{2}$/.test(to)) {
      startsAtFilter.lt = new Date(
        parseTashkentDateTime(to, "00:00").getTime() + 24 * 60 * 60 * 1000
      );
    }

    const [bookings, barbers, services] = await Promise.all([
      prisma.booking.findMany({
        where: {
          ...(barberId ? { barberId } : {}),
          ...(status ? { status } : {}),
          ...(source ? { source } : {}),
          ...(Object.keys(startsAtFilter).length > 0
            ? { startsAt: startsAtFilter }
            : {}),
          ...(q
            ? {
                OR: [
                  { publicToken: { contains: q, mode: "insensitive" } },
                  { client: { name: { contains: q, mode: "insensitive" } } },
                  { client: { phone: { contains: q, mode: "insensitive" } } },
                ],
              }
            : {}),
        },
        orderBy: { startsAt: "asc" },
        take: 250,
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
      }),
      prisma.barber.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, slug: true, grade: true, isActive: true },
      }),
      prisma.service.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: {
          id: true,
          name: true,
          slug: true,
          durationMin: true,
          priceUzs: true,
          isActive: true,
        },
      }),
    ]);

    return NextResponse.json({
      bookings: bookings.map((b) => ({
        ...b,
        startsAt: b.startsAt.toISOString(),
        endsAt: b.endsAt.toISOString(),
        createdAt: b.createdAt.toISOString(),
        updatedAt: b.updatedAt.toISOString(),
        completedAt: b.completedAt?.toISOString() ?? null,
        cancelledAt: b.cancelledAt?.toISOString() ?? null,
        paidAt: b.paidAt?.toISOString() ?? null,
        expiresAt: b.expiresAt?.toISOString() ?? null,
      })),
      barbers,
      services,
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function POST(req: NextRequest) {
  try {
    await requireAdmin();

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json(
        { error: "Некорректный формат запроса" },
        { status: 400 }
      );
    }

    const parsed = createAdminBookingSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля записи" },
        { status: 400 }
      );
    }

    const input = parsed.data;
    try {
      const result = await createBooking({
        serviceId: input.serviceId,
        barberId: input.barberId || undefined,
        dateIso: input.date,
        time: input.time,
        clientName: input.clientName,
        clientPhone: input.clientPhone,
        clientComment: input.clientComment,
        source: BookingSource.ADMIN,
        skipLeadCheck: true,
      });

      return NextResponse.json(result, { status: 201 });
    } catch (err) {
      if (err instanceof BookingConflictError) {
        const fresh = await getAvailableSlots({
          dateIso: input.date,
          serviceId: input.serviceId,
          barberId: input.barberId || undefined,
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
