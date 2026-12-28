import { NextRequest, NextResponse } from "next/server";
import { BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { barberId } = await requireBarberContext(sp.get("barberId"));
    const q = sp.get("q")?.trim() || "";

    const clients = await prisma.client.findMany({
      where: {
        bookings: { some: { barberId } },
        ...(q
          ? {
              OR: [
                { name: { contains: q, mode: "insensitive" } },
                { phone: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        bookings: {
          where: { barberId },
          orderBy: { startsAt: "desc" },
          select: {
            id: true,
            startsAt: true,
            status: true,
            priceUzs: true,
            service: { select: { name: true } },
          },
        },
        notes: {
          where: { barberId },
          select: { note: true, updatedAt: true },
        },
      },
    });

    const mapped = clients
      .map((c) => {
        const latest = c.bookings[0];
        const completed = c.bookings.filter(
          (b) => b.status === BookingStatus.COMPLETED
        );
        const totalSpentUzs = completed.reduce((sum, b) => sum + b.priceUzs, 0);
        return {
          id: c.id,
          name: c.name,
          phone: c.phone,
          telegramUsername: c.telegramUsername,
          totalVisits: c.bookings.length,
          completedVisits: completed.length,
          lastVisitAt: latest ? latest.startsAt.toISOString() : null,
          lastServiceName: latest?.service.name ?? null,
          totalSpentUzs,
          note: c.notes[0]?.note ?? "",
          noteUpdatedAt: c.notes[0]?.updatedAt.toISOString() ?? null,
        };
      })
      .sort((a, b) =>
        (b.lastVisitAt ?? "").localeCompare(a.lastVisitAt ?? "")
      );

    return NextResponse.json({ clients: mapped });
  } catch (err) {
    return handleApiError(err);
  }
}
