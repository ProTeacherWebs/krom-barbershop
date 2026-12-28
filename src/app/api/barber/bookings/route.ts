import { NextRequest, NextResponse } from "next/server";
import { BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";
import { parseTashkentDateTime } from "@/lib/slots";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { barberId } = await requireBarberContext(sp.get("barberId"));

    const from = sp.get("from");
    const to = sp.get("to");
    const statusParam = sp.get("status");
    const q = sp.get("q")?.trim() || "";

    const status =
      statusParam && Object.values(BookingStatus).includes(statusParam as BookingStatus)
        ? (statusParam as BookingStatus)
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

    const bookings = await prisma.booking.findMany({
      where: {
        barberId,
        ...(status ? { status } : {}),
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
      take: 300,
      include: {
        service: {
          select: {
            id: true,
            name: true,
            slug: true,
            durationMin: true,
            priceUzs: true,
          },
        },
        client: {
          select: {
            id: true,
            name: true,
            phone: true,
            telegramUsername: true,
            notes: {
              where: { barberId },
              select: { note: true, updatedAt: true },
            },
          },
        },
      },
    });

    return NextResponse.json({
      barberId,
      bookings: bookings.map((b) => ({
        id: b.id,
        publicToken: b.publicToken,
        status: b.status,
        source: b.source,
        startsAt: b.startsAt.toISOString(),
        endsAt: b.endsAt.toISOString(),
        priceUzs: b.priceUzs,
        durationMin: b.durationMin,
        clientComment: b.clientComment,
        paymentStatus: b.paymentStatus,
        paymentProvider: b.paymentProvider,
        service: b.service,
        client: {
          id: b.client.id,
          name: b.client.name,
          phone: b.client.phone,
          telegramUsername: b.client.telegramUsername,
          privateNote: b.client.notes[0]?.note ?? null,
        },
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
