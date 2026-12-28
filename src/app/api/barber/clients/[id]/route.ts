import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";

export const dynamic = "force-dynamic";

const noteSchema = z.object({
  note: z.string().max(2000, "Заметка не должна превышать 2000 символов"),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { barberId } = await requireBarberContext();
    const { id } = await context.params;

    const client = await prisma.client.findFirst({
      where: {
        id,
        bookings: { some: { barberId } },
      },
      include: {
        notes: {
          where: { barberId },
          select: { note: true, updatedAt: true },
        },
        bookings: {
          where: { barberId },
          orderBy: { startsAt: "desc" },
          include: {
            service: {
              select: {
                id: true,
                name: true,
                durationMin: true,
                priceUzs: true,
              },
            },
          },
        },
      },
    });

    if (!client) {
      return NextResponse.json({ error: "Клиент не найден" }, { status: 404 });
    }

    return NextResponse.json({
      client: {
        id: client.id,
        name: client.name,
        phone: client.phone,
        telegramUsername: client.telegramUsername,
      },
      note: client.notes[0]?.note ?? "",
      noteUpdatedAt: client.notes[0]?.updatedAt.toISOString() ?? null,
      bookings: client.bookings.map((b) => ({
        id: b.id,
        publicToken: b.publicToken,
        startsAt: b.startsAt.toISOString(),
        endsAt: b.endsAt.toISOString(),
        status: b.status,
        priceUzs: b.priceUzs,
        durationMin: b.durationMin,
        clientComment: b.clientComment,
        service: b.service,
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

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

    const parsed = noteSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Некорректный текст заметки" },
        { status: 400 }
      );
    }

    // Ensure the client actually has a booking with this barber
    const hasBooking = await prisma.booking.findFirst({
      where: { barberId, clientId: id },
      select: { id: true },
    });
    if (!hasBooking) {
      return NextResponse.json({ error: "Клиент не найден" }, { status: 404 });
    }

    const trimmed = parsed.data.note.trim();
    if (!trimmed) {
      await prisma.barberClientNote.deleteMany({
        where: { barberId, clientId: id },
      });
      return NextResponse.json({ note: "", noteUpdatedAt: null });
    }

    const saved = await prisma.barberClientNote.upsert({
      where: { barberId_clientId: { barberId, clientId: id } },
      update: { note: trimmed },
      create: { barberId, clientId: id, note: trimmed },
    });

    return NextResponse.json({
      note: saved.note,
      noteUpdatedAt: saved.updatedAt.toISOString(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
