import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { BookingSource, BookingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  BookingConflictError,
  createBooking,
  isExclusionConstraintError,
} from "@/lib/booking-service";
import { getTashkentDayOfWeek, parseTashkentDateTime } from "@/lib/slots";

function findFutureWorkingDateIso(workingDays: number[], minOffsetDays: number): string {
  const base = new Date();
  for (let offset = minOffsetDays; offset < minOffsetDays + 30; offset++) {
    const dt = new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + offset));
    const dateIso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    if (workingDays.includes(getTashkentDayOfWeek(dateIso))) {
      return dateIso;
    }
  }
  throw new Error("Could not find a working day for test barber");
}

describe("Booking concurrency & PostgreSQL btree_gist exclusion constraint", () => {
  const testPhone = "+998900009988";
  let barberId = "";
  let barberSlug = "";
  let serviceId = "";
  let serviceSlug = "";
  let dateIso = "";
  const createdTokens: string[] = [];

  beforeAll(async () => {
    const barber = await prisma.barber.findFirstOrThrow({
      where: { slug: "artem-volkov" },
      include: {
        workingHours: true,
        services: {
          include: { service: true },
        },
      },
    });
    const serviceLink = barber.services.find((s) => s.service.slug === "signature-cut") ?? barber.services[0];
    if (!serviceLink) {
      throw new Error("Test barber has no services attached");
    }

    barberId = barber.id;
    barberSlug = barber.slug;
    serviceId = serviceLink.service.id;
    serviceSlug = serviceLink.service.slug;

    const workingDays = barber.workingHours.filter((w) => w.isWorking).map((w) => w.dayOfWeek);
    dateIso = findFutureWorkingDateIso(workingDays, 40);
  });

  afterAll(async () => {
    const client = await prisma.client.findUnique({ where: { phone: testPhone } });
    if (createdTokens.length > 0) {
      await prisma.booking.deleteMany({
        where: { publicToken: { in: createdTokens } },
      });
    }
    if (client) {
      await prisma.booking.deleteMany({ where: { clientId: client.id } });
      await prisma.client.delete({ where: { id: client.id } });
    }
    await prisma.$disconnect();
  });

  it("allows exactly 1 booking when 5 concurrent createBooking calls target the same slot", async () => {
    const results = await Promise.allSettled(
      Array.from({ length: 5 }, (_, idx) =>
        createBooking({
          barberSlug,
          serviceSlug,
          dateIso,
          time: "12:00",
          clientName: `Тест Гонки ${idx + 1}`,
          clientPhone: testPhone,
          source: BookingSource.WEB,
        })
      )
    );

    const fulfilled = results.filter(
      (r): r is PromiseFulfilledResult<Awaited<ReturnType<typeof createBooking>>> =>
        r.status === "fulfilled"
    );
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );

    fulfilled.forEach((f) => createdTokens.push(f.value.booking.publicToken));

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(4);
    for (const err of rejected) {
      expect(err.reason).toBeInstanceOf(BookingConflictError);
    }
  });

  it("enforces PostgreSQL btree_gist constraint (23P01) directly under parallel inserts", async () => {
    const client = await prisma.client.upsert({
      where: { phone: testPhone },
      update: {},
      create: { name: "Direct DB Test", phone: testPhone },
    });

    const startsAt = parseTashkentDateTime(dateIso, "16:00");
    const endsAt = new Date(startsAt.getTime() + 60 * 60_000);
    const tokens = ["KRMDBRACE1", "KRMDBRACE2", "KRMDBRACE3", "KRMDBRACE4"];
    createdTokens.push(...tokens);

    const results = await Promise.allSettled(
      tokens.map((publicToken) =>
        prisma.booking.create({
          data: {
            publicToken,
            barberId,
            serviceId,
            clientId: client.id,
            startsAt,
            endsAt,
            priceUzs: 220000,
            durationMin: 60,
            status: BookingStatus.CONFIRMED,
            source: BookingSource.WEB,
          },
        })
      )
    );

    const fulfilled = results.filter((r) => r.status === "fulfilled");
    const rejected = results.filter(
      (r): r is PromiseRejectedResult => r.status === "rejected"
    );

    expect(fulfilled).toHaveLength(1);
    expect(rejected).toHaveLength(3);
    for (const err of rejected) {
      expect(isExclusionConstraintError(err.reason)).toBe(true);
    }
  });
});
