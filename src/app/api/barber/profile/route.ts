import { NextRequest, NextResponse } from "next/server";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";

export const dynamic = "force-dynamic";

const portfolioItemSchema = z.object({
  imageUrl: z.string().trim().min(1, "Укажите URL изображения"),
  caption: z.string().trim().min(1, "Укажите подпись").max(160),
  category: z.string().trim().min(1, "Укажите категорию").max(60),
  sortOrder: z.number().int().min(0).optional(),
});

const patchProfileSchema = z.object({
  bio: z.string().trim().min(5, "Описание должно быть не менее 5 символов").max(1500).optional(),
  approachQuote: z.string().trim().min(3, "Укажите цитату подхода").max(500).optional(),
  specialties: z.array(z.string().trim().min(1)).max(20).optional(),
  portfolio: z.array(portfolioItemSchema).max(30).optional(),
});

export async function GET(req: NextRequest) {
  try {
    const { barberId } = await requireBarberContext(
      req.nextUrl.searchParams.get("barberId")
    );

    const barber = await prisma.barber.findUnique({
      where: { id: barberId },
      select: {
        id: true,
        slug: true,
        name: true,
        firstName: true,
        lastName: true,
        grade: true,
        experienceYears: true,
        bio: true,
        approachQuote: true,
        specialties: true,
        photoUrl: true,
        ratingAvg: true,
        reviewsCount: true,
        portfolio: {
          orderBy: { sortOrder: "asc" },
          select: {
            id: true,
            imageUrl: true,
            caption: true,
            category: true,
            sortOrder: true,
          },
        },
      },
    });

    if (!barber) {
      return NextResponse.json({ error: "Профиль мастера не найден" }, { status: 404 });
    }

    return NextResponse.json({ barber });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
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

    const parsed = patchProfileSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message ?? "Проверьте поля профиля" },
        { status: 400 }
      );
    }

    const data = parsed.data;
    const updated = await prisma.$transaction(async (tx) => {
      if (
        data.bio !== undefined ||
        data.approachQuote !== undefined ||
        data.specialties !== undefined
      ) {
        await tx.barber.update({
          where: { id: barberId },
          data: {
            ...(data.bio !== undefined ? { bio: data.bio } : {}),
            ...(data.approachQuote !== undefined
              ? { approachQuote: data.approachQuote }
              : {}),
            ...(data.specialties !== undefined
              ? { specialties: data.specialties }
              : {}),
          },
        });
      }

      if (data.portfolio !== undefined) {
        await tx.barberPortfolioImage.deleteMany({ where: { barberId } });
        if (data.portfolio.length > 0) {
          await tx.barberPortfolioImage.createMany({
            data: data.portfolio.map((item, idx) => ({
              barberId,
              imageUrl: item.imageUrl,
              caption: item.caption,
              category: item.category,
              sortOrder: item.sortOrder ?? idx,
            })),
          });
        }
      }

      return tx.barber.findUniqueOrThrow({
        where: { id: barberId },
        select: {
          id: true,
          slug: true,
          name: true,
          firstName: true,
          lastName: true,
          grade: true,
          experienceYears: true,
          bio: true,
          approachQuote: true,
          specialties: true,
          photoUrl: true,
          ratingAvg: true,
          reviewsCount: true,
          portfolio: {
            orderBy: { sortOrder: "asc" },
            select: {
              id: true,
              imageUrl: true,
              caption: true,
              category: true,
              sortOrder: true,
            },
          },
        },
      });
    });

    revalidatePath(`/barbers/${updated.slug}`);
    revalidatePath("/barbers");

    return NextResponse.json({ barber: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
