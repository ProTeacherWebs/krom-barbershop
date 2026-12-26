import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAvailableSlots } from "@/lib/slots";

export const dynamic = "force-dynamic";

const querySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Некорректный формат даты"),
  serviceId: z.string().optional(),
  serviceSlug: z.string().optional(),
  barberId: z.string().optional(),
  barberSlug: z.string().optional(),
});

export async function GET(req: NextRequest) {
  const { searchParams } = req.nextUrl;
  const parsed = querySchema.safeParse({
    date: searchParams.get("date") ?? "",
    serviceId: searchParams.get("serviceId") ?? undefined,
    serviceSlug: searchParams.get("serviceSlug") ?? undefined,
    barberId: searchParams.get("barberId") ?? undefined,
    barberSlug: searchParams.get("barberSlug") ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "Некорректные параметры запроса" },
      { status: 400 }
    );
  }

  try {
    const data = await getAvailableSlots({
      dateIso: parsed.data.date,
      serviceId: parsed.data.serviceId,
      serviceSlug: parsed.data.serviceSlug,
      barberId: parsed.data.barberId,
      barberSlug: parsed.data.barberSlug,
    });
    return NextResponse.json(data);
  } catch (err) {
    console.error("GET /api/slots error:", err);
    return NextResponse.json(
      { error: "Не удалось загрузить свободное время. Попробуйте позже." },
      { status: 500 }
    );
  }
}
