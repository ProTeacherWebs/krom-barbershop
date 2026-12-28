import { NextRequest, NextResponse } from "next/server";
import { ExceptionStatus, ExceptionType, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";
import { timeToMinutes, toDateOnlyUtc } from "@/lib/slots";

const hhmmRegex = /^\d{2}:\d{2}$/;

const createExceptionSchema = z.object({
  barberId: z.string().min(1, "Выберите мастера"),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Некорректная дата"),
  type: z.nativeEnum(ExceptionType),
  status: z.nativeEnum(ExceptionStatus).optional(),
  startTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  endTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  breakStart: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  breakEnd: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  reason: z.string().trim().max(300).nullable().optional(),
});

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

    const parsed = createExceptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля исключения" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const startTime = data.startTime || null;
    const endTime = data.endTime || null;
    const breakStart = data.breakStart || null;
    const breakEnd = data.breakEnd || null;

    if (data.type === ExceptionType.CUSTOM_HOURS) {
      if (!startTime || !endTime || timeToMinutes(endTime) <= timeToMinutes(startTime)) {
        return NextResponse.json(
          { error: "Для изменённых часов укажите корректное начало и окончание смены" },
          { status: 400 }
        );
      }
    }

    if (data.type === ExceptionType.EXTRA_BREAK) {
      if (!breakStart || !breakEnd || timeToMinutes(breakEnd) <= timeToMinutes(breakStart)) {
        return NextResponse.json(
          { error: "Для дополнительного перерыва укажите корректное начало и окончание" },
          { status: 400 }
        );
      }
    }

    const created = await prisma.scheduleException.create({
      data: {
        barberId: data.barberId,
        date: toDateOnlyUtc(data.date),
        type: data.type,
        status: data.status ?? ExceptionStatus.APPROVED,
        startTime,
        endTime,
        breakStart,
        breakEnd,
        reason: data.reason || null,
        createdByRole: Role.ADMIN,
      },
      include: {
        barber: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json(
      {
        exception: {
          ...created,
          date: created.date.toISOString().slice(0, 10),
        },
      },
      { status: 201 }
    );
  } catch (err) {
    return handleApiError(err);
  }
}
