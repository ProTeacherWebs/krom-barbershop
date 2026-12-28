import { NextRequest, NextResponse } from "next/server";
import { ExceptionStatus, ExceptionType, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";
import { timeToMinutes, toDateOnlyUtc } from "@/lib/slots";

const hhmmRegex = /^\d{2}:\d{2}$/;

const createExceptionSchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Некорректная дата"),
  type: z.nativeEnum(ExceptionType),
  startTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  endTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  breakStart: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  breakEnd: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  reason: z.string().trim().max(300).nullable().optional(),
});

export async function POST(req: NextRequest) {
  try {
    const { barberId } = await requireBarberContext();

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
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля запроса" },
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
          { error: "Укажите корректное время начала и окончания смены" },
          { status: 400 }
        );
      }
    }

    if (data.type === ExceptionType.EXTRA_BREAK) {
      if (!breakStart || !breakEnd || timeToMinutes(breakEnd) <= timeToMinutes(breakStart)) {
        return NextResponse.json(
          { error: "Укажите корректное время начала и окончания перерыва" },
          { status: 400 }
        );
      }
    }

    const created = await prisma.scheduleException.create({
      data: {
        barberId,
        date: toDateOnlyUtc(data.date),
        type: data.type,
        status: ExceptionStatus.PENDING,
        startTime,
        endTime,
        breakStart,
        breakEnd,
        reason: data.reason || null,
        createdByRole: Role.BARBER,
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
