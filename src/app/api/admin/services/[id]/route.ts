import { NextRequest, NextResponse } from "next/server";
import { ServiceCategory } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const updateServiceSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug: только латиница, цифры и дефис")
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  category: z.nativeEnum(ServiceCategory).optional(),
  description: z.string().trim().min(5).max(1000).optional(),
  durationMin: z.coerce.number().int().min(10).max(300).optional(),
  priceUzs: z.coerce.number().int().min(0).max(100_000_000).optional(),
  isPopular: z.boolean().optional(),
  isActive: z.boolean().optional(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  barberIds: z.array(z.string()).optional(),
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

    const parsed = updateServiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля услуги" },
        { status: 400 }
      );
    }

    const data = parsed.data;

    const service = await prisma.$transaction(async (tx) => {
      await tx.service.update({
        where: { id },
        data: {
          ...(data.slug !== undefined ? { slug: data.slug } : {}),
          ...(data.name !== undefined ? { name: data.name } : {}),
          ...(data.category !== undefined ? { category: data.category } : {}),
          ...(data.description !== undefined ? { description: data.description } : {}),
          ...(data.durationMin !== undefined ? { durationMin: data.durationMin } : {}),
          ...(data.priceUzs !== undefined ? { priceUzs: data.priceUzs } : {}),
          ...(data.isPopular !== undefined ? { isPopular: data.isPopular } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
          ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
        },
      });

      if (data.barberIds !== undefined) {
        await tx.barberService.deleteMany({ where: { serviceId: id } });
        if (data.barberIds.length > 0) {
          await tx.barberService.createMany({
            data: data.barberIds.map((barberId) => ({ barberId, serviceId: id })),
            skipDuplicates: true,
          });
        }
      }

      return tx.service.findUniqueOrThrow({
        where: { id },
        include: {
          barbers: { select: { barberId: true } },
          _count: { select: { bookings: true } },
        },
      });
    });

    return NextResponse.json({ service });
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

    await prisma.service.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
