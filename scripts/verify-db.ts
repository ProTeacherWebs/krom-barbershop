import "dotenv/config";
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();

async function main() {
  const [users, barbers, portfolio, services, hours, exceptions, clients, bookings, reviews] =
    await Promise.all([
      prisma.user.count(),
      prisma.barber.count(),
      prisma.barberPortfolioImage.count(),
      prisma.service.count(),
      prisma.workingHours.count(),
      prisma.scheduleException.count(),
      prisma.client.count(),
      prisma.booking.count(),
      prisma.review.count(),
    ]);

  console.log("=== TABLE COUNTS ===");
  console.table({
    User: users,
    Barber: barbers,
    BarberPortfolioImage: portfolio,
    Service: services,
    WorkingHours: hours,
    ScheduleException: exceptions,
    Client: clients,
    Booking: bookings,
    Review: reviews,
  });

  // 1. Проверка расширения btree_gist
  const ext = await prisma.$queryRaw<Array<{ extname: string }>>`
    SELECT extname FROM pg_extension WHERE extname = 'btree_gist'
  `;
  if (ext.length === 0) {
    throw new Error("Extension btree_gist is NOT installed!");
  }
  console.log("btree_gist extension: OK");

  // 2. Проверка exclusion constraint
  const constraint = await prisma.$queryRaw<Array<{ conname: string; def: string }>>`
    SELECT conname, pg_get_constraintdef(oid) AS def
    FROM pg_constraint
    WHERE conname = 'booking_no_overlap_per_barber'
  `;
  if (constraint.length === 0) {
    throw new Error("Constraint booking_no_overlap_per_barber NOT found!");
  }
  console.log("Exclusion constraint:", constraint[0].conname, "->", constraint[0].def);

  // 3. Проверка реального перехвата конфликта 23P01 в транзакции с rollback
  const sampleBooking = await prisma.booking.findFirst({
    where: { status: "CONFIRMED" },
  });
  if (!sampleBooking) {
    throw new Error("No CONFIRMED booking found to test overlap constraint!");
  }

  let caught23P01 = false;
  try {
    await prisma.$transaction(async (tx) => {
      const overlapStart = new Date(sampleBooking.startsAt.getTime() + 15 * 60_000);
      const overlapEnd = new Date(overlapStart.getTime() + 45 * 60_000);
      await tx.booking.create({
        data: {
          publicToken: "KRMTESTCONFLICT",
          barberId: sampleBooking.barberId,
          serviceId: sampleBooking.serviceId,
          clientId: sampleBooking.clientId,
          startsAt: overlapStart,
          endsAt: overlapEnd,
          priceUzs: sampleBooking.priceUzs,
          durationMin: 45,
          status: "CONFIRMED",
          source: "WEB",
        },
      });
    });
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    const code =
      typeof err === "object" && err !== null && "code" in err
        ? String((err as { code?: unknown }).code)
        : "";
    if (message.includes("23P01") || message.includes("booking_no_overlap_per_barber") || code === "23P01") {
      caught23P01 = true;
      console.log("Overlap conflict check: OK (PostgreSQL rejected duplicate slot with 23P01 / booking_no_overlap_per_barber)");
    } else {
      throw err;
    }
  }

  if (!caught23P01) {
    throw new Error("EXPECTED exclusion violation 23P01, but overlapping booking was allowed!");
  }
}

main()
  .catch((err) => {
    console.error("Verify failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
