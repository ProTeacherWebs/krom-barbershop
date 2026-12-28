import { describe, expect, it } from "vitest";
import {
  BookingStatus,
  ExceptionStatus,
  ExceptionType,
  ServiceCategory,
} from "@prisma/client";
import { signSessionToken, verifySessionToken } from "@/lib/auth-edge";
import { hashPassword, verifyPassword } from "@/lib/auth";
import {
  computeAdminAnalyticsFromData,
  computeBarberAvailableMinutesForDay,
} from "@/lib/analytics";
import { parseTashkentDateTime } from "@/lib/slots";

describe("JWT auth helpers", () => {
  it("signs and verifies ADMIN and BARBER session tokens", async () => {
    const adminPayload = {
      userId: "u-admin",
      email: "admin@krombarber.uz",
      role: "ADMIN" as const,
      name: "Администратор",
      barberId: null,
    };
    const token = await signSessionToken(adminPayload);
    const verified = await verifySessionToken(token);
    expect(verified).toEqual(adminPayload);

    const barberPayload = {
      userId: "u-barber",
      email: "artem@krombarber.uz",
      role: "BARBER" as const,
      name: "Артём Волков",
      barberId: "barber-1",
    };
    const bToken = await signSessionToken(barberPayload);
    expect(await verifySessionToken(bToken)).toEqual(barberPayload);
  });

  it("rejects tampered or invalid tokens", async () => {
    expect(await verifySessionToken("not-a-jwt")).toBeNull();
    const token = await signSessionToken({
      userId: "u1",
      email: "admin@krombarber.uz",
      role: "ADMIN",
      name: "Admin",
      barberId: null,
    });
    const tampered = `${token.slice(0, -3)}xxx`;
    expect(await verifySessionToken(tampered)).toBeNull();
  });

  it("hashes and verifies passwords with bcrypt", async () => {
    const hash = await hashPassword("AdminKrom2026!");
    expect(hash).not.toBe("AdminKrom2026!");
    expect(await verifyPassword("AdminKrom2026!", hash)).toBe(true);
    expect(await verifyPassword("WrongPassword", hash)).toBe(false);
  });
});

describe("analytics engine", () => {
  const regularHours = {
    isWorking: true,
    startTime: "10:00",
    endTime: "18:00",
    breakStart: "14:00",
    breakEnd: "14:30",
  };

  it("computes barber available minutes across exceptions", () => {
    expect(computeBarberAvailableMinutesForDay(regularHours, [])).toBe(450);

    expect(
      computeBarberAvailableMinutesForDay(regularHours, [
        {
          type: ExceptionType.VACATION,
          status: ExceptionStatus.APPROVED,
          startTime: null,
          endTime: null,
          breakStart: null,
          breakEnd: null,
        },
      ])
    ).toBe(0);

    // Custom hours override regular day off
    expect(
      computeBarberAvailableMinutesForDay(
        { ...regularHours, isWorking: false },
        [
          {
            type: ExceptionType.CUSTOM_HOURS,
            status: ExceptionStatus.APPROVED,
            startTime: "12:00",
            endTime: "17:00",
            breakStart: null,
            breakEnd: null,
          },
        ]
      )
    ).toBe(300);

    // Extra break overlapping lunch should not double-subtract
    expect(
      computeBarberAvailableMinutesForDay(regularHours, [
        {
          type: ExceptionType.EXTRA_BREAK,
          status: ExceptionStatus.APPROVED,
          startTime: null,
          endTime: null,
          breakStart: "14:15",
          breakEnd: "15:00",
        },
      ])
    ).toBe(420); // 480 - (14:00..15:00 = 60)
  });

  it("aggregates revenue, retention, utilization, top services, and Tashkent heatmap", () => {
    // 2026-12-21 is Monday
    const result = computeAdminAnalyticsFromData({
      fromIso: "2026-12-21",
      toIso: "2026-12-21",
      barbers: [
        {
          id: "b1",
          name: "Артём Волков",
          grade: "Бренд-барбер",
          ratingAvg: 4.95,
          workingHours: [
            { dayOfWeek: 1, ...regularHours },
          ],
          exceptions: [],
        },
      ],
      bookings: [
        {
          id: "bk1",
          barberId: "b1",
          serviceId: "s1",
          serviceName: "Авторская стрижка",
          serviceCategory: ServiceCategory.HAIRCUTS,
          clientId: "c1",
          startsAt: parseTashkentDateTime("2026-12-21", "11:00"),
          durationMin: 60,
          priceUzs: 250000,
          status: BookingStatus.COMPLETED,
        },
        {
          id: "bk2",
          barberId: "b1",
          serviceId: "s2",
          serviceName: "Моделирование бороды",
          serviceCategory: ServiceCategory.BEARD,
          clientId: "c2",
          startsAt: parseTashkentDateTime("2026-12-21", "15:00"),
          durationMin: 30,
          priceUzs: 150000,
          status: BookingStatus.CONFIRMED,
        },
        {
          id: "bk3",
          barberId: "b1",
          serviceId: "s1",
          serviceName: "Авторская стрижка",
          serviceCategory: ServiceCategory.HAIRCUTS,
          clientId: "c3",
          startsAt: parseTashkentDateTime("2026-12-21", "16:00"),
          durationMin: 60,
          priceUzs: 250000,
          status: BookingStatus.CANCELLED,
        },
        {
          id: "bk4",
          barberId: "b1",
          serviceId: "s1",
          serviceName: "Авторская стрижка",
          serviceCategory: ServiceCategory.HAIRCUTS,
          clientId: "c4",
          startsAt: parseTashkentDateTime("2026-12-21", "17:00"),
          durationMin: 60,
          priceUzs: 250000,
          status: BookingStatus.NO_SHOW,
        },
      ],
      clientLifetimeVisits: {
        c1: 3, // returning
        c2: 1, // new
      },
    });

    expect(result.summary.totalBookings).toBe(4);
    expect(result.summary.actualRevenueUzs).toBe(250000);
    expect(result.summary.forecastRevenueUzs).toBe(150000);
    expect(result.summary.totalProjectedRevenueUzs).toBe(400000);
    expect(result.summary.cancellationRatePct).toBe(25);
    expect(result.summary.noShowRatePct).toBe(25);
    expect(result.retention).toEqual({
      totalClients: 2,
      returningClients: 1,
      retentionRatePct: 50,
    });

    // Utilization: 90 booked / 450 available = 20%
    expect(result.barberUtilization[0]?.utilizationPct).toBe(20);
    expect(result.topServices[0]?.serviceId).toBe("s1");

    // Heatmap checks Monday (dayIndex 1) at 11:00 and 15:00 in Tashkent time
    const mon11 = result.heatmap.cells.find(
      (c) => c.dayIndex === 1 && c.hour === 11
    );
    const mon15 = result.heatmap.cells.find(
      (c) => c.dayIndex === 1 && c.hour === 15
    );
    const mon16 = result.heatmap.cells.find(
      (c) => c.dayIndex === 1 && c.hour === 16
    );
    expect(mon11?.count).toBe(1);
    expect(mon15?.count).toBe(1);
    expect(mon16?.count).toBe(0); // CANCELLED excluded from heatmap
  });
});
