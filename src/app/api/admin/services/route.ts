import { NextRequest, NextResponse } from "next/server";
import { ServiceCategory } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const createServiceSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug: только латиница в нижнем регистре, цифры и дефис"),
  name: z.string().trim().min(2, "Укажите название услуги").max(120),
  category: z.nativeEnum(ServiceCategory),
  description: z.string().trim().min(5, "Добавьте описание").max(1000),
  durationMin: z.coerce.number().int().min(10).max(300),
  priceUzs: z.coerce.number().int().min(0).max(100_000_000),
  isPopular: z.boolean().default(false),
  isActive: z.boolean().default(true),
  sortOrder: z.coerce.number().int().min(0).default(0),
  barberIds: z.array(z.string()).default([]),
});

export async function GET() {
  try {
    await requireAdmin();

    const [services, barbers] = await Promise.all([
      prisma.service.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          barbers: { select: { barberId: true } },
          _count: { select: { bookings: true } },
        },
      }),
      prisma.barber.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, grade: true, isActive: true },
      }),
    ]);

    return NextResponse.json({ services, barbers });
  } catch (err) {
    return handleApiError(err);
  }
}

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

    const parsed = createServiceSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля услуги" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const service = await prisma.$transaction(async (tx) => {
      const created = await tx.service.create({
        data: {
          slug: data.slug,
          name: data.name,
          category: data.category,
          description: data.description,
          durationMin: data.durationMin,
          priceUzs: data.priceUzs,
          isPopular: data.isPopular,
          isActive: data.isActive,
          sortOrder: data.sortOrder,
        },
      });

      if (data.barberIds.length > 0) {
        await tx.barberService.createMany({
          data: data.barberIds.map((barberId) => ({
            barberId,
            serviceId: created.id,
          })),
          skipDuplicates: true,
        });
      }

      return tx.service.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          barbers: { select: { barberId: true } },
          _count: { select: { bookings: true } },
        },
      });
    });

    return NextResponse.json({ service }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
