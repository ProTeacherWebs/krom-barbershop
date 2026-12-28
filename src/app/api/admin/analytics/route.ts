import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError, requireAdmin } from "@/lib/auth";
import { getAdminAnalytics } from "@/lib/analytics";
import { getTashkentNowParts } from "@/lib/slots";

export const dynamic = "force-dynamic";

function shiftIsoDate(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  const ry = dt.getUTCFullYear();
  const rm = String(dt.getUTCMonth() + 1).padStart(2, "0");
  const rd = String(dt.getUTCDate()).padStart(2, "0");
  return `${ry}-${rm}-${rd}`;
}

export async function GET(req: NextRequest) {
  try {
    await requireAdmin();

    const sp = req.nextUrl.searchParams;
    const { dateIso: todayIso } = getTashkentNowParts();
    const fromParam = sp.get("from");
    const toParam = sp.get("to");
    const barberId = sp.get("barberId") || undefined;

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

    const [analytics, barbers] = await Promise.all([
      getAdminAnalytics({ fromIso, toIso, barberId }),
      prisma.barber.findMany({
        orderBy: [{ sortOrder: "asc" }, { name: "asc" }],
        select: { id: true, name: true, grade: true, isActive: true },
      }),
    ]);

    return NextResponse.json({ analytics, barbers });
  } catch (err) {
    return handleApiError(err);
  }
}
