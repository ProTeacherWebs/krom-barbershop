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

const createBarberSchema = z.object({
  slug: z
    .string()
    .trim()
    .min(2)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "Slug: только латиница в нижнем регистре, цифры и дефис"),
  name: z.string().trim().min(2).max(120).optional(),
  firstName: z.string().trim().min(1, "Укажите имя").max(60),
  lastName: z.string().trim().min(1, "Укажите фамилию").max(60),
  grade: z.string().trim().min(2, "Укажите грейд").max(80),
  gradeLevel: z.nativeEnum(GradeLevel),
  experienceYears: z.coerce.number().int().min(0).max(60),
  bio: z.string().trim().min(5, "Добавьте краткое описание").max(1500),
  approachQuote: z.string().trim().min(3, "Добавьте цитату подхода").max(500),
  specialties: z.array(z.string().trim().min(1)).max(20).default([]),
  photoUrl: z.string().trim().min(1, "Укажите фото мастера"),
  telegramChatId: z.string().trim().max(64).optional().nullable(),
  sortOrder: z.coerce.number().int().min(0).default(0),
  isActive: z.boolean().default(true),
  serviceIds: z.array(z.string()).default([]),
  portfolio: z.array(portfolioItemSchema).default([]),
  accountEmail: z.string().trim().email("Некорректный email аккаунта").optional().or(z.literal("")),
  accountPassword: z.string().min(6, "Пароль должен быть не менее 6 символов").optional().or(z.literal("")),
});

export async function GET() {
  try {
    await requireAdmin();

    const [barbers, services] = await Promise.all([
      prisma.barber.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        include: {
          user: { select: { id: true, email: true } },
          portfolio: { orderBy: { sortOrder: "asc" } },
          services: { select: { serviceId: true } },
          workingHours: { orderBy: { dayOfWeek: "asc" } },
          _count: { select: { bookings: true, reviews: true } },
        },
      }),
      prisma.service.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, category: true, isActive: true },
      }),
    ]);

    return NextResponse.json({ barbers, services });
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

    const parsed = createBarberSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля формы" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const accountEmail = data.accountEmail ? data.accountEmail.toLowerCase() : "";
    const accountPassword = data.accountPassword ?? "";

    if (accountEmail && !accountPassword) {
      return NextResponse.json(
        { error: "Укажите пароль для создания учётной записи мастера" },
        { status: 400 }
      );
    }

    const fullName =
      data.name && data.name.length >= 2
        ? data.name
        : `${data.firstName} ${data.lastName}`.trim();

    const passwordHash =
      accountEmail && accountPassword ? await hashPassword(accountPassword) : null;

    const barber = await prisma.$transaction(async (tx) => {
      const created = await tx.barber.create({
        data: {
          slug: data.slug,
          name: fullName,
          firstName: data.firstName,
          lastName: data.lastName,
          grade: data.grade,
          gradeLevel: data.gradeLevel,
          experienceYears: data.experienceYears,
          bio: data.bio,
          approachQuote: data.approachQuote,
          specialties: data.specialties,
          photoUrl: data.photoUrl,
          telegramChatId: data.telegramChatId?.trim() || null,
          sortOrder: data.sortOrder,
          isActive: data.isActive,
        },
      });

      // Default regular hours: Mon-Sat 10:00-22:00 (break 14:00-14:30), Sun off
      await tx.workingHours.createMany({
        data: [0, 1, 2, 3, 4, 5, 6].map((dow) => ({
          barberId: created.id,
          dayOfWeek: dow,
          isWorking: dow !== 0,
          startTime: "10:00",
          endTime: "22:00",
          breakStart: "14:00",
          breakEnd: "14:30",
        })),
      });

      if (data.serviceIds.length > 0) {
        await tx.barberService.createMany({
          data: data.serviceIds.map((serviceId) => ({
            barberId: created.id,
            serviceId,
          })),
          skipDuplicates: true,
        });
      }

      if (data.portfolio.length > 0) {
        await tx.barberPortfolioImage.createMany({
          data: data.portfolio.map((item, idx) => ({
            barberId: created.id,
            imageUrl: item.imageUrl,
            caption: item.caption,
            category: item.category,
            sortOrder: item.sortOrder ?? idx,
          })),
        });
      }

      if (accountEmail && passwordHash) {
        await tx.user.create({
          data: {
            email: accountEmail,
            passwordHash,
            role: Role.BARBER,
            name: fullName,
            barberId: created.id,
          },
        });
      }

      return tx.barber.findUniqueOrThrow({
        where: { id: created.id },
        include: {
          user: { select: { id: true, email: true } },
          portfolio: { orderBy: { sortOrder: "asc" } },
          services: { select: { serviceId: true } },
          workingHours: { orderBy: { dayOfWeek: "asc" } },
          _count: { select: { bookings: true, reviews: true } },
        },
      });
    });

    return NextResponse.json({ barber }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
