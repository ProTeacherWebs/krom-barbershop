import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const sp = req.nextUrl.searchParams;
    const barberId = sp.get("barberId") || undefined;
    const publishedParam = sp.get("published");
    const ratingParam = sp.get("rating");

    const isPublished =
      publishedParam === "true"
        ? true
        : publishedParam === "false"
          ? false
          : undefined;
    const rating =
      ratingParam && /^[1-5]$/.test(ratingParam)
        ? Number(ratingParam)
        : undefined;

    const [reviews, barbers, allStats, publishedCount] = await Promise.all([
      prisma.review.findMany({
        where: {
          ...(barberId ? { barberId } : {}),
          ...(isPublished !== undefined ? { isPublished } : {}),
          ...(rating !== undefined ? { rating } : {}),
        },
        orderBy: { createdAt: "desc" },
        include: {
          barber: { select: { id: true, name: true, slug: true } },
        },
      }),
      prisma.barber.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, ratingAvg: true, reviewsCount: true },
      }),
      prisma.review.aggregate({
        _count: { id: true },
        _avg: { rating: true },
      }),
      prisma.review.count({ where: { isPublished: true } }),
    ]);

    const total = allStats._count.id;
    const avgRating =
      allStats._avg.rating !== null
        ? Math.round(allStats._avg.rating * 100) / 100
        : 5.0;

    return NextResponse.json({
      reviews: reviews.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
      barbers,
      stats: {
        total,
        published: publishedCount,
        hidden: Math.max(0, total - publishedCount),
        avgRating,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}
