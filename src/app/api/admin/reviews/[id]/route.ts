import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";

const patchReviewSchema = z.object({
  isPublished: z.boolean().optional(),
  adminReply: z.string().trim().max(1000).nullable().optional(),
});

async function recalculateBarberRating(
  tx: Prisma.TransactionClient,
  barberId: string
) {
  const agg = await tx.review.aggregate({
    where: { barberId, isPublished: true },
    _avg: { rating: true },
    _count: { id: true },
  });

  const count = agg._count.id;
  const avg =
    count > 0 && agg._avg.rating !== null
      ? Math.round(agg._avg.rating * 100) / 100
      : 5.0;

  await tx.barber.update({
    where: { id: barberId },
    data: {
      ratingAvg: avg,
      reviewsCount: count,
    },
  });
}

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

    const parsed = patchReviewSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Некорректные данные" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const review = await prisma.$transaction(async (tx) => {
      const updated = await tx.review.update({
        where: { id },
        data: {
          ...(data.isPublished !== undefined
            ? { isPublished: data.isPublished }
            : {}),
          ...(data.adminReply !== undefined
            ? { adminReply: data.adminReply ? data.adminReply : null }
            : {}),
        },
        include: {
          barber: { select: { id: true, name: true, slug: true } },
        },
      });

      await recalculateBarberRating(tx, updated.barberId);
      return updated;
    });

    return NextResponse.json({
      review: {
        ...review,
        createdAt: review.createdAt.toISOString(),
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

    await prisma.$transaction(async (tx) => {
      const deleted = await tx.review.delete({
        where: { id },
        select: { barberId: true },
      });
      await recalculateBarberRating(tx, deleted.barberId);
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
