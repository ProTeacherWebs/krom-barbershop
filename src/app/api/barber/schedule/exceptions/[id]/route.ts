import { NextRequest, NextResponse } from "next/server";
import { ExceptionStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { barberId } = await requireBarberContext();
    const { id } = await context.params;

    const existing = await prisma.scheduleException.findUnique({
      where: { id },
      select: { id: true, barberId: true, status: true },
    });

    if (!existing || existing.barberId !== barberId) {
      return NextResponse.json({ error: "Запрос не найден" }, { status: 404 });
    }

    if (existing.status !== ExceptionStatus.PENDING) {
      return NextResponse.json(
        { error: "Удалить можно только запрос со статусом «На рассмотрении»" },
        { status: 400 }
      );
    }

    await prisma.scheduleException.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
