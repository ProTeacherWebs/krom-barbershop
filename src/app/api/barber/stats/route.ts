import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { requireBarberContext } from "@/lib/barber-auth";
import { getAdminAnalytics } from "@/lib/analytics";
import { getTashkentNowParts } from "@/lib/slots";

export const dynamic = "force-dynamic";

function shiftIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export async function GET(req: NextRequest) {
  try {
    const sp = req.nextUrl.searchParams;
    const { barberId } = await requireBarberContext(sp.get("barberId"));

    const { dateIso: todayIso } = getTashkentNowParts();
    const fromParam = sp.get("from");
    const toParam = sp.get("to");

    const toIso =
      toParam && /^\d{4}-\d{2}-\d{2}$/.test(toParam) ? toParam : todayIso;
    const fromIso =
      fromParam && /^\d{4}-\d{2}-\d{2}$/.test(fromParam)
        ? fromParam
        : shiftIsoDate(toIso, -29);

    if (fromIso > toIso) {
      return NextResponse.json(
        { error: "Дата начала периода не может быть позже даты окончания" },
        { status: 400 }
      );
    }

    const [analytics, barber, reviews] = await Promise.all([
      getAdminAnalytics({ fromIso, toIso, barberId }),
      prisma.barber.findUniqueOrThrow({
        where: { id: barberId },
        select: {
          id: true,
          slug: true,
          name: true,
          grade: true,
          ratingAvg: true,
          reviewsCount: true,
        },
      }),
      prisma.review.findMany({
        where: { barberId },
        orderBy: { createdAt: "desc" },
        select: {
          id: true,
          authorName: true,
          rating: true,
          comment: true,
          serviceName: true,
          adminReply: true,
          isPublished: true,
          createdAt: true,
        },
      }),
    ]);

    return NextResponse.json({
      analytics,
      barber,
      reviews: reviews.map((r) => ({
        ...r,
        createdAt: r.createdAt.toISOString(),
      })),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
