import { describe, expect, it } from "vitest";
import {
  BookingStatus,
  ExceptionStatus,
  ExceptionType,
} from "@prisma/client";
import {
  computeDaySlots,
  parseTashkentDateTime,
} from "@/lib/slots";

const BASE_WORKING_HOURS = {
  isWorking: true,
  startTime: "10:00",
  endTime: "18:00",
  breakStart: "14:00",
  breakEnd: "14:30",
};

const FUTURE_DATE = "2030-05-15";
const FIXED_NOW = new Date("2030-05-01T06:00:00Z");

describe("computeDaySlots", () => {
  it("respects regular working hours and lunch break", () => {
    const res = computeDaySlots({
      dateIso: FUTURE_DATE,
      durationMin: 60,
      workingHours: BASE_WORKING_HOURS,
      exceptions: [],
      activeBookings: [],
      now: FIXED_NOW,
    });

    expect(res.isDayOff).toBe(false);
    const byTime = new Map(res.slots.map((s) => [s.time, s.available]));

    expect(byTime.get("10:00")).toBe(true);
    expect(byTime.get("13:00")).toBe(true); // 13:00–14:00 не пересекает обед
    expect(byTime.get("13:30")).toBe(false); // 13:30–14:30 пересекает 14:00–14:30
    expect(byTime.get("14:00")).toBe(false);
    expect(byTime.get("14:30")).toBe(true);
    expect(byTime.get("17:00")).toBe(true); // 17:00–18:00
    expect(byTime.has("17:30")).toBe(false);
  });

  it("blocks entire day on DAY_OFF, VACATION, and SICK_LEAVE", () => {
    for (const type of [
      ExceptionType.DAY_OFF,
      ExceptionType.VACATION,
      ExceptionType.SICK_LEAVE,
    ]) {
      const res = computeDaySlots({
        dateIso: FUTURE_DATE,
        durationMin: 60,
        workingHours: BASE_WORKING_HOURS,
        exceptions: [
          {
            type,
            status: ExceptionStatus.APPROVED,
            startTime: null,
            endTime: null,
            breakStart: null,
            breakEnd: null,
          },
        ],
        activeBookings: [],
        now: FIXED_NOW,
      });

      expect(res.isDayOff).toBe(true);
      expect(res.slots).toEqual([]);
    }
  });

  it("ignores PENDING exceptions until approved", () => {
    const res = computeDaySlots({
      dateIso: FUTURE_DATE,
      durationMin: 60,
      workingHours: BASE_WORKING_HOURS,
      exceptions: [
        {
          type: ExceptionType.DAY_OFF,
          status: ExceptionStatus.PENDING,
          startTime: null,
          endTime: null,
          breakStart: null,
          breakEnd: null,
        },
      ],
      activeBookings: [],
      now: FIXED_NOW,
    });

    expect(res.isDayOff).toBe(false);
    expect(res.slots.some((s) => s.available)).toBe(true);
  });

  it("supports CUSTOM_HOURS overriding a regular day off", () => {
    const res = computeDaySlots({
      dateIso: FUTURE_DATE,
      durationMin: 60,
      workingHours: { ...BASE_WORKING_HOURS, isWorking: false },
      exceptions: [
        {
          type: ExceptionType.CUSTOM_HOURS,
          status: ExceptionStatus.APPROVED,
          startTime: "12:00",
          endTime: "15:00",
          breakStart: null,
          breakEnd: null,
        },
      ],
      activeBookings: [],
      now: FIXED_NOW,
    });

    expect(res.isDayOff).toBe(false);
    expect(res.slots.map((s) => s.time)).toEqual([
      "12:00",
      "12:30",
      "13:00",
      "13:30",
      "14:00",
    ]);
  });

  it("blocks slots overlapping EXTRA_BREAK and active bookings, ignores CANCELLED", () => {
    const res = computeDaySlots({
      dateIso: FUTURE_DATE,
      durationMin: 60,
      workingHours: { ...BASE_WORKING_HOURS, breakStart: null, breakEnd: null },
      exceptions: [
        {
          type: ExceptionType.EXTRA_BREAK,
          status: ExceptionStatus.APPROVED,
          startTime: null,
          endTime: null,
          breakStart: "11:00",
          breakEnd: "12:00",
        },
      ],
      activeBookings: [
        {
          startsAt: parseTashkentDateTime(FUTURE_DATE, "15:00"),
          endsAt: parseTashkentDateTime(FUTURE_DATE, "16:00"),
          status: BookingStatus.CONFIRMED,
        },
        {
          startsAt: parseTashkentDateTime(FUTURE_DATE, "16:00"),
          endsAt: parseTashkentDateTime(FUTURE_DATE, "17:00"),
          status: BookingStatus.CANCELLED,
        },
      ],
      now: FIXED_NOW,
    });

    const byTime = new Map(res.slots.map((s) => [s.time, s.available]));
    expect(byTime.get("10:00")).toBe(true);
    expect(byTime.get("10:30")).toBe(false); // 10:30–11:30 hits EXTRA_BREAK
    expect(byTime.get("11:00")).toBe(false);
    expect(byTime.get("12:00")).toBe(true);
    expect(byTime.get("14:30")).toBe(false); // hits 15:00–16:00 booking
    expect(byTime.get("15:00")).toBe(false);
    expect(byTime.get("16:00")).toBe(true); // CANCELLED ignored
  });

  it("filters past slots on today with lead time buffer", () => {
    // 2030-05-15 11:10 Asia/Tashkent = 06:10 UTC
    const nowTashkent1110 = new Date("2030-05-15T06:10:00Z");
    const res = computeDaySlots({
      dateIso: FUTURE_DATE,
      durationMin: 60,
      workingHours: BASE_WORKING_HOURS,
      exceptions: [],
      activeBookings: [],
      now: nowTashkent1110,
      minLeadMinutes: 30,
    });

    expect(res.slots[0]?.time).toBe("12:00");
  });
});
