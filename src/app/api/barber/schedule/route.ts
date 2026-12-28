import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const { barberId } = await requireBarberContext(
      req.nextUrl.searchParams.get("barberId")
    );

    const [workingRows, exceptions] = await Promise.all([
      prisma.workingHours.findMany({
        where: { barberId },
        orderBy: { dayOfWeek: "asc" },
      }),
      prisma.scheduleException.findMany({
        where: { barberId },
        orderBy: [{ date: "asc" }, { createdAt: "desc" }],
      }),
    ]);

    const byDow = new Map(workingRows.map((w) => [w.dayOfWeek, w]));
    const workingHours = [0, 1, 2, 3, 4, 5, 6].map((dow) => {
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

    return NextResponse.json({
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
