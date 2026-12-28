import { NextRequest, NextResponse } from "next/server";
import { GradeLevel, Role } from "@prisma/client";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError, hashPassword, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

const portfolioItemSchema = z.object({
  imageUrl: z.string().trim().min(1, "Укажите URL изображения"),
  caption: z.string().trim().min(1, "Укажите подпись").max(160),
  category: z.string().trim().min(1, "Укажите категорию").max(60),
  sortOrder: z.number().int().min(0).optional(),
});

const updateBarberSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug: только латиница, цифры и дефис")
    .optional(),
  name: z.string().trim().min(2).max(120).optional(),
  firstName: z.string().trim().min(1).max(60).optional(),
  lastName: z.string().trim().min(1).max(60).optional(),
  grade: z.string().trim().min(2).max(80).optional(),
  gradeLevel: z.nativeEnum(GradeLevel).optional(),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  bio: z.string().trim().min(5).max(1500).optional(),
  approachQuote: z.string().trim().min(3).max(500).optional(),
  specialties: z.array(z.string().trim().min(1)).max(20).optional(),
  photoUrl: z.string().trim().min(1).optional(),
  telegramChatId: z.string().trim().max(64).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).optional(),
  isActive: z.boolean().optional(),
  serviceIds: z.array(z.string()).optional(),
  portfolio: z.array(portfolioItemSchema).optional(),
  accountEmail: z.string().trim().email("Некорректный email").optional().or(z.literal("")),
  accountPassword: z.string().min(6, "Пароль должен быть не менее 6 символов").optional().or(z.literal("")),
});

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const barber = await prisma.barber.findUnique({
      where: { id },
      include: {
        user: { select: { id: true, email: true } },
        portfolio: { orderBy: { sortOrder: "asc" } },
        services: { select: { serviceId: true } },
        workingHours: { orderBy: { dayOfWeek: "asc" } },
        _count: { select: { bookings: true, reviews: true } },
      },
    });

    if (!barber) {
      return NextResponse.json({ error: "Мастер не найден" }, { status: 404 });
    }

    return NextResponse.json({ barber });
  } catch (err) {
    return handleApiError(err);
  }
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

    const parsed = updateBarberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля формы" },
        { status: 400 }
      );
    }

    const existing = await prisma.barber.findUnique({
      where: { id },
      include: { user: true },
    });
    if (!existing) {
      return NextResponse.json({ error: "Мастер не найден" }, { status: 404 });
    }

    const data = parsed.data;
    const accountEmail =
      data.accountEmail !== undefined ? data.accountEmail.toLowerCase() : undefined;
    const accountPassword = data.accountPassword ?? "";

    if (accountEmail && !existing.user && !accountPassword) {
      return NextResponse.json(
        { error: "Укажите пароль для создания нового аккаунта мастера" },
        { status: 400 }
      );
    }

    const passwordHash = accountPassword
      ? await hashPassword(accountPassword)
      : undefined;

    const firstName = data.firstName ?? existing.firstName;
    const lastName = data.lastName ?? existing.lastName;
    const nextName =
      data.name ??
      (data.firstName !== undefined || data.lastName !== undefined
        ? `${firstName} ${lastName}`.trim()
        : existing.name);

    const updated = await prisma.$transaction(async (tx) => {
      await tx.barber.update({
        where: { id },
        data: {
          ...(data.slug !== undefined ? { slug: data.slug } : {}),
          name: nextName,
          ...(data.firstName !== undefined ? { firstName: data.firstName } : {}),
          ...(data.lastName !== undefined ? { lastName: data.lastName } : {}),
          ...(data.grade !== undefined ? { grade: data.grade } : {}),
          ...(data.gradeLevel !== undefined ? { gradeLevel: data.gradeLevel } : {}),
          ...(data.experienceYears !== undefined
            ? { experienceYears: data.experienceYears }
            : {}),
          ...(data.bio !== undefined ? { bio: data.bio } : {}),
          ...(data.approachQuote !== undefined
            ? { approachQuote: data.approachQuote }
            : {}),
          ...(data.specialties !== undefined ? { specialties: data.specialties } : {}),
          ...(data.photoUrl !== undefined ? { photoUrl: data.photoUrl } : {}),
          ...(data.telegramChatId !== undefined
            ? { telegramChatId: data.telegramChatId?.trim() || null }
            : {}),
          ...(data.sortOrder !== undefined ? { sortOrder: data.sortOrder } : {}),
          ...(data.isActive !== undefined ? { isActive: data.isActive } : {}),
        },
      });

      if (data.serviceIds !== undefined) {
        await tx.barberService.deleteMany({ where: { barberId: id } });
        if (data.serviceIds.length > 0) {
          await tx.barberService.createMany({
            data: data.serviceIds.map((serviceId) => ({ barberId: id, serviceId })),
            skipDuplicates: true,
          });
        }
      }

      if (data.portfolio !== undefined) {
        await tx.barberPortfolioImage.deleteMany({ where: { barberId: id } });
        if (data.portfolio.length > 0) {
          await tx.barberPortfolioImage.createMany({
            data: data.portfolio.map((item, idx) => ({
              barberId: id,
              imageUrl: item.imageUrl,
              caption: item.caption,
              category: item.category,
              sortOrder: item.sortOrder ?? idx,
            })),
          });
        }
      }

      if (accountEmail && accountEmail.length > 0) {
        if (existing.user) {
          await tx.user.update({
            where: { id: existing.user.id },
            data: {
              email: accountEmail,
              name: nextName,
              ...(passwordHash ? { passwordHash } : {}),
            },
          });
        } else if (passwordHash) {
          await tx.user.create({
            data: {
              email: accountEmail,
              passwordHash,
              role: Role.BARBER,
              name: nextName,
              barberId: id,
            },
          });
        }
      } else if (passwordHash && existing.user) {
        await tx.user.update({
          where: { id: existing.user.id },
          data: { passwordHash, name: nextName },
        });
      }

      return tx.barber.findUniqueOrThrow({
        where: { id },
        include: {
          user: { select: { id: true, email: true } },
          portfolio: { orderBy: { sortOrder: "asc" } },
          services: { select: { serviceId: true } },
          workingHours: { orderBy: { dayOfWeek: "asc" } },
          _count: { select: { bookings: true, reviews: true } },
        },
      });
    });

    return NextResponse.json({ barber: updated });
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

    await prisma.barber.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (err) {
    return handleApiError(err);
  }
}
