import { NextRequest, NextResponse } from "next/server";
import { ExceptionStatus, ExceptionType } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";
import { toDateOnlyUtc } from "@/lib/slots";

const hhmmRegex = /^\d{2}:\d{2}$/;

const patchExceptionSchema = z.object({
  status: z.nativeEnum(ExceptionStatus).optional(),
  type: z.nativeEnum(ExceptionType).optional(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  startTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  endTime: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  breakStart: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  breakEnd: z.string().regex(hhmmRegex).nullable().optional().or(z.literal("")),
  reason: z.string().trim().max(300).nullable().optional(),
});

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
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

    const parsed = patchExceptionSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Некорректные данные" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updated = await prisma.scheduleException.update({
      where: { id },
      data: {
        ...(data.status !== undefined ? { status: data.status } : {}),
        ...(data.type !== undefined ? { type: data.type } : {}),
        ...(data.date !== undefined ? { date: toDateOnlyUtc(data.date) } : {}),
        ...(data.startTime !== undefined ? { startTime: data.startTime || null } : {}),
        ...(data.endTime !== undefined ? { endTime: data.endTime || null } : {}),
        ...(data.breakStart !== undefined ? { breakStart: data.breakStart || null } : {}),
        ...(data.breakEnd !== undefined ? { breakEnd: data.breakEnd || null } : {}),
        ...(data.reason !== undefined ? { reason: data.reason || null } : {}),
      },
      include: {
        barber: { select: { id: true, name: true } },
      },
    });

    return NextResponse.json({
      exception: {
        ...updated,
        date: updated.date.toISOString().slice(0, 10),
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;

    await prisma.scheduleException.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
