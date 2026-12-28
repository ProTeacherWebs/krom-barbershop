import { NextRequest, NextResponse } from "next/server";
import { ExceptionStatus } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";
import { timeToMinutes } from "@/lib/slots";

export const dynamic = "force-dynamic";

const hhmmRegex = /^\d{2}:\d{2}$/;

const daySchema = z.object({
  dayOfWeek: z.number().int().min(0).max(6),
  isWorking: z.boolean(),
  startTime: z.string().regex(hhmmRegex, "Формат времени HH:mm"),
  endTime: z.string().regex(hhmmRegex, "Формат времени HH:mm"),
  breakStart: z.string().regex(hhmmRegex, "Формат времени HH:mm").nullable().optional(),
  breakEnd: z.string().regex(hhmmRegex, "Формат времени HH:mm").nullable().optional(),
});

const putScheduleSchema = z.object({
  barberId: z.string().min(1),
  days: z.array(daySchema).length(7, "Требуется расписание на все 7 дней недели"),
});

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const barberId = req.nextUrl.searchParams.get("barberId") || undefined;
    const statusParam = req.nextUrl.searchParams.get("status");
    const statusFilter =
      statusParam && Object.values(ExceptionStatus).includes(statusParam as ExceptionStatus)
        ? (statusParam as ExceptionStatus)
        : undefined;

    const [barbers, exceptions] = await Promise.all([
      prisma.barber.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, grade: true, isActive: true },
      }),
      prisma.scheduleException.findMany({
        where: {
          ...(barberId ? { barberId } : {}),
          ...(statusFilter ? { status: statusFilter } : {}),
        },
        orderBy: [{ date: "asc" }, { createdAt: "desc" }],
        include: {
          barber: { select: { id: true, name: true } },
        },
      }),
    ]);

    const targetBarberId = barberId ?? barbers[0]?.id;
    let workingHours: Array<{
      dayOfWeek: number;
      isWorking: boolean;
      startTime: string;
      endTime: string;
      breakStart: string | null;
      breakEnd: string | null;
    }> = [];

    if (targetBarberId) {
      const existing = await prisma.workingHours.findMany({
        where: { barberId: targetBarberId },
      });
      const byDow = new Map(existing.map((w) => [w.dayOfWeek, w]));
      workingHours = [0, 1, 2, 3, 4, 5, 6].map((dow) => {
        const row = byDow.get(dow);
        return {
          dayOfWeek: dow,
          isWorking: row?.isWorking ?? dow !== 0,
          startTime: row?.startTime ?? "10:00",
          endTime: row?.endTime ?? "22:00",
          breakStart: row?.breakStart ?? null,
          breakEnd: row?.breakEnd ?? null,
        };
      });
    }

    return NextResponse.json({
      barbers,
      activeBarberId: targetBarberId ?? null,
      workingHours,
      exceptions: exceptions.map((ex) => ({
        ...ex,
        date: ex.date.toISOString().slice(0, 10),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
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

    const parsed = putScheduleSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте расписание" },
        { status: 400 }
      );
    }

    const { barberId, days } = parsed.data;
    for (const day of days) {
      if (day.isWorking) {
        if (timeToMinutes(day.endTime) <= timeToMinutes(day.startTime)) {
          return NextResponse.json(
            { error: "Время окончания смены должно быть позже начала" },
            { status: 400 }
          );
        }
        if (day.breakStart && day.breakEnd) {
          if (timeToMinutes(day.breakEnd) <= timeToMinutes(day.breakStart)) {
            return NextResponse.json(
              { error: "Время окончания обеда должно быть позже начала" },
              { status: 400 }
            );
          }
        }
      }
    }

    await prisma.$transaction(
      days.map((day) =>
        prisma.workingHours.upsert({
          where: {
            barberId_dayOfWeek: { barberId, dayOfWeek: day.dayOfWeek },
          },
          update: {
            isWorking: day.isWorking,
            startTime: day.startTime,
            endTime: day.endTime,
            breakStart: day.breakStart || null,
            breakEnd: day.breakEnd || null,
          },
          create: {
            barberId,
            dayOfWeek: day.dayOfWeek,
            isWorking: day.isWorking,
            startTime: day.startTime,
            endTime: day.endTime,
            breakStart: day.breakStart || null,
            breakEnd: day.breakEnd || null,
          },
        })
      )
    );

    const updated = await prisma.workingHours.findMany({
      where: { barberId },
      orderBy: { dayOfWeek: "asc" },
    });

    return NextResponse.json({ workingHours: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
