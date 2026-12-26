import {
  GradeLevel,
  ServiceCategory as PrismaServiceCategory,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { getNearestSlotForBarber } from "@/lib/slots";
import { BARBERS, REVIEWS, SERVICES } from "@/data/mock-data";
import type {
  BarberProfile,
  ReviewItem,
  ServiceCategory,
  ServiceItem,
} from "@/types/barbershop";

const PRISMA_CATEGORY_TO_UI: Record<PrismaServiceCategory, ServiceCategory> = {
  [PrismaServiceCategory.HAIRCUTS]: "haircuts",
  [PrismaServiceCategory.BEARD]: "beard",
  [PrismaServiceCategory.COMBOS]: "combos",
  [PrismaServiceCategory.CARE]: "care",
};

const PRISMA_GRADE_TO_UI: Record<GradeLevel, BarberProfile["gradeLevel"]> = {
  [GradeLevel.BRAND]: "brand",
  [GradeLevel.TOP]: "top",
  [GradeLevel.SENIOR]: "senior",
  [GradeLevel.MASTER]: "master",
};

const DEFAULT_SLOT_LABELS = [
  { label: "Сегодня, 17:30", offset: 0, time: "17:30" },
  { label: "Сегодня, 19:00", offset: 0, time: "19:00" },
  { label: "Завтра, 12:00", offset: 1, time: "12:00" },
  { label: "Сегодня, 16:00", offset: 0, time: "16:00" },
];

const RU_MONTHS = [
  "января",
  "февраля",
  "марта",
  "апреля",
  "мая",
  "июня",
  "июля",
  "августа",
  "сентября",
  "октября",
  "ноября",
  "декабря",
];

function formatDateRu(date: Date): string {
  return `${date.getDate()} ${RU_MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export async function getActiveServices(): Promise<ServiceItem[]> {
  if (!process.env.DATABASE_URL) {
    return SERVICES;
  }

  try {
    const rows = await prisma.service.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    if (rows.length === 0) return SERVICES;

    return rows.map((row) => ({
      id: row.id,
      slug: row.slug,
      name: row.name,
      category: PRISMA_CATEGORY_TO_UI[row.category],
      description: row.description,
      durationMin: row.durationMin,
      priceUzs: row.priceUzs,
      isPopular: row.isPopular,
      isActive: row.isActive,
      sortOrder: row.sortOrder,
    }));
  } catch (err) {
    console.warn("Falling back to static services:", err);
    return SERVICES;
  }
}

export async function getActiveBarbers(): Promise<BarberProfile[]> {
  if (!process.env.DATABASE_URL) {
    return BARBERS;
  }

  try {
    const rows = await prisma.barber.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
      include: {
        portfolio: { orderBy: { sortOrder: "asc" } },
        services: true,
        workingHours: { orderBy: { dayOfWeek: "asc" } },
      },
    });
    if (rows.length === 0) return BARBERS;

    const rowsWithNearest = await Promise.all(
      rows.map(async (row, idx) => {
        const slotFallback = DEFAULT_SLOT_LABELS[idx % DEFAULT_SLOT_LABELS.length];
        const nearest = await getNearestSlotForBarber(row.id, 60, 14).catch(
          () => null
        );
        const workingRows = row.workingHours.filter((w) => w.isWorking);
        const firstWorking = workingRows[0];

        return {
          id: row.id,
          slug: row.slug,
          name: row.name,
          firstName: row.firstName,
          lastName: row.lastName,
          grade: row.grade,
          gradeLevel: PRISMA_GRADE_TO_UI[row.gradeLevel],
          experienceYears: row.experienceYears,
          bio: row.bio,
          approachQuote: row.approachQuote,
          specialties: row.specialties,
          photoUrl: row.photoUrl,
          sortOrder: row.sortOrder,
          isActive: row.isActive,
          ratingAvg: row.ratingAvg,
          reviewsCount: row.reviewsCount,
          nextSlotLabel: nearest?.label ?? slotFallback.label,
          nextSlotDateOffset: nearest?.dateOffset ?? slotFallback.offset,
          nextSlotTime: nearest?.time ?? slotFallback.time,
          serviceIds: row.services.map((s) => s.serviceId),
          portfolio: row.portfolio.map((p) => ({
            id: p.id,
            imageUrl: p.imageUrl,
            caption: p.caption,
            category: p.category,
            sortOrder: p.sortOrder,
          })),
          workingDays:
            workingRows.length > 0
              ? workingRows.map((w) => w.dayOfWeek)
              : [1, 2, 3, 4, 5],
          workStart: firstWorking?.startTime ?? "10:00",
          workEnd: firstWorking?.endTime ?? "22:00",
        };
      })
    );

    return rowsWithNearest;
  } catch (err) {
    console.warn("Falling back to static barbers:", err);
    return BARBERS;
  }
}

export async function getBarberBySlug(slug: string): Promise<BarberProfile | null> {
  const barbers = await getActiveBarbers();
  return barbers.find((b) => b.slug === slug) ?? null;
}

export async function getPublishedReviews(barberId?: string): Promise<ReviewItem[]> {
  if (!process.env.DATABASE_URL) {
    return barberId
      ? REVIEWS.filter((r) => r.barberId === barberId)
      : REVIEWS;
  }

  try {
    const rows = await prisma.review.findMany({
      where: {
        isPublished: true,
        ...(barberId ? { barberId } : {}),
      },
      orderBy: { createdAt: "desc" },
      include: {
        barber: { select: { slug: true, name: true } },
      },
    });
    if (rows.length === 0) {
      return barberId ? [] : REVIEWS;
    }

    return rows.map((row) => ({
      id: row.id,
      barberId: row.barberId,
      barberSlug: row.barber.slug,
      barberName: row.barber.name,
      authorName: row.authorName,
      rating: row.rating,
      comment: row.comment,
      serviceName: row.serviceName ?? "Услуга клуба",
      dateLabel: formatDateRu(row.createdAt),
      adminReply: row.adminReply ?? undefined,
      isPublished: row.isPublished,
    }));
  } catch (err) {
    console.warn("Falling back to static reviews:", err);
    return barberId ? [] : REVIEWS;
  }
}
