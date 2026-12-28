import { describe, expect, it } from "vitest";
import { BookingStatus, PaymentStatus, ServiceCategory } from "@prisma/client";
import {
  buildPaycomInvoicePayload,
  parsePaycomInvoicePayload,
  toUzsTiyin,
  validatePreCheckout,
} from "@/lib/payments";
import { computeAdminAnalyticsFromData } from "@/lib/analytics";
import { parseTashkentDateTime } from "@/lib/slots";

describe("Paycom payment helpers", () => {
  it("converts UZS prices to tiyin accurately", () => {
    expect(toUzsTiyin(220000)).toBe(22_000_000);
    expect(toUzsTiyin(0)).toBe(0);
    expect(toUzsTiyin(-5000)).toBe(0);
  });

  it("builds and parses invoice payload safely", () => {
    const payload = buildPaycomInvoicePayload("cm9xyz12345");
    expect(payload).toBe("paycom:booking:cm9xyz12345");
    expect(Buffer.byteLength(payload, "utf8")).toBeLessThanOrEqual(128);
    expect(parsePaycomInvoicePayload(payload)).toBe("cm9xyz12345");
    expect(parsePaycomInvoicePayload("invalid:payload")).toBeNull();
  });

  it("validates pre_checkout_query strictly", () => {
    const now = new Date("2026-12-28T10:00:00Z");
    const validBooking = {
      id: "bk1",
      status: BookingStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      priceUzs: 200000,
      paymentAmountUzs: 200000,
      expiresAt: new Date("2026-12-28T10:08:00Z"),
    };

    expect(
      validatePreCheckout({
        booking: validBooking,
        currency: "UZS",
        totalAmountTiyin: 20_000_000,
        now,
      })
    ).toEqual({ ok: true });

    // Expired reservation
    expect(
      validatePreCheckout({
        booking: { ...validBooking, expiresAt: new Date("2026-12-28T09:59:00Z") },
        currency: "UZS",
        totalAmountTiyin: 20_000_000,
        now,
      }).ok
    ).toBe(false);

    // Already paid
    expect(
      validatePreCheckout({
        booking: {
          ...validBooking,
          status: BookingStatus.CONFIRMED,
          paymentStatus: PaymentStatus.PAID,
        },
        currency: "UZS",
        totalAmountTiyin: 20_000_000,
        now,
      }).ok
    ).toBe(false);

    // Wrong currency or amount
    expect(
      validatePreCheckout({
        booking: validBooking,
        currency: "USD",
        totalAmountTiyin: 20_000_000,
        now,
      }).ok
    ).toBe(false);

    expect(
      validatePreCheckout({
        booking: validBooking,
        currency: "UZS",
        totalAmountTiyin: 19_000_000,
        now,
      }).ok
    ).toBe(false);

    expect(
      validatePreCheckout({
        booking: null,
        currency: "UZS",
        totalAmountTiyin: 20_000_000,
        now,
      }).ok
    ).toBe(false);
  });

  it("tracks paidRevenueUzs and paidCount in analytics", () => {
    const res = computeAdminAnalyticsFromData({
      fromIso: "2026-12-28",
      toIso: "2026-12-28",
      barbers: [],
      bookings: [
        {
          id: "b1",
          barberId: "br1",
          serviceId: "s1",
          serviceName: "Стрижка",
          serviceCategory: ServiceCategory.HAIRCUTS,
          clientId: "c1",
          startsAt: parseTashkentDateTime("2026-12-28", "12:00"),
          durationMin: 60,
          priceUzs: 220000,
          status: BookingStatus.CONFIRMED,
          paymentStatus: PaymentStatus.PAID,
          paymentAmountUzs: 220000,
        },
        {
          id: "b2",
          barberId: "br1",
          serviceId: "s1",
          serviceName: "Стрижка",
          serviceCategory: ServiceCategory.HAIRCUTS,
          clientId: "c2",
          startsAt: parseTashkentDateTime("2026-12-28", "15:00"),
          durationMin: 60,
          priceUzs: 220000,
          status: BookingStatus.COMPLETED,
          paymentStatus: PaymentStatus.UNPAID,
        },
      ],
      clientLifetimeVisits: { c1: 1, c2: 1 },
    });

    expect(res.summary.paidCount).toBe(1);
    expect(res.summary.paidRevenueUzs).toBe(220000);
  });
});
