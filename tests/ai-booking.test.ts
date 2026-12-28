import { describe, expect, it } from "vitest";
import { ExceptionStatus, ExceptionType } from "@prisma/client";
import {
  buildAlternativesKeyboard,
  diagnoseBarberDayReason,
} from "@/lib/ai-booking-alternatives";
import type { ComputedSlot } from "@/lib/slots";

const BASE_HOURS = {
  isWorking: true,
  startTime: "10:00",
  endTime: "18:00",
  breakStart: "14:00",
  breakEnd: "14:30",
};

function makeSlots(entries: Array<[string, boolean]>): ComputedSlot[] {
  return entries.map(([time, available]) => ({
    iso: `2030-05-15T${time}:00+05:00`,
    time,
    period: Number(time.slice(0, 2)) < 12 ? "morning" : Number(time.slice(0, 2)) < 17 ? "day" : "evening",
    available,
  }));
}

describe("diagnoseBarberDayReason", () => {
  it("reports VACATION, SICK_LEAVE, and DAY_OFF when approved", () => {
    for (const [type, expected] of [
      [ExceptionType.VACATION, "VACATION"],
      [ExceptionType.SICK_LEAVE, "SICK_LEAVE"],
      [ExceptionType.DAY_OFF, "DAY_OFF"],
    ] as const) {
      const res = diagnoseBarberDayReason({
        workingHours: BASE_HOURS,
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
        slots: [],
        requestedTime: "15:00",
      });
      expect(res.reason).toBe(expected);
      expect(res.sameDayAlternatives).toEqual([]);
    }
  });

  it("ignores PENDING exceptions and reports AVAILABLE when requested slot is free", () => {
    const res = diagnoseBarberDayReason({
      workingHours: BASE_HOURS,
      exceptions: [
        {
          type: ExceptionType.VACATION,
          status: ExceptionStatus.PENDING,
          startTime: null,
          endTime: null,
          breakStart: null,
          breakEnd: null,
        },
      ],
      slots: makeSlots([
        ["14:30", true],
        ["15:00", true],
        ["16:00", true],
      ]),
      requestedTime: "15:00",
    });
    expect(res.reason).toBe("AVAILABLE");
  });

  it("reports REGULAR_DAY_OFF when barber is not working and has no CUSTOM_HOURS", () => {
    const res = diagnoseBarberDayReason({
      workingHours: { ...BASE_HOURS, isWorking: false },
      exceptions: [],
      slots: [],
      requestedTime: "12:00",
    });
    expect(res.reason).toBe("REGULAR_DAY_OFF");
  });

  it("reports SLOT_BUSY and returns nearest same-day alternatives", () => {
    const res = diagnoseBarberDayReason({
      workingHours: BASE_HOURS,
      exceptions: [],
      slots: makeSlots([
        ["10:00", true],
        ["11:00", true],
        ["13:00", true],
        ["14:30", true],
        ["15:00", false],
        ["15:30", true],
        ["16:00", true],
        ["16:30", true],
        ["17:00", true],
      ]),
      requestedTime: "15:00",
    });
    expect(res.reason).toBe("SLOT_BUSY");
    expect(res.sameDayAlternatives).toHaveLength(6);
    expect(res.sameDayAlternatives).toContain("14:30");
    expect(res.sameDayAlternatives).toContain("15:30");
    expect(res.sameDayAlternatives).not.toContain("10:00");
  });

  it("reports OUT_OF_HOURS when requested time is not in slot grid but day has free windows", () => {
    const res = diagnoseBarberDayReason({
      workingHours: BASE_HOURS,
      exceptions: [],
      slots: makeSlots([
        ["12:00", true],
        ["13:00", true],
      ]),
      requestedTime: "21:00",
    });
    expect(res.reason).toBe("OUT_OF_HOURS");
    expect(res.sameDayAlternatives).toEqual(["12:00", "13:00"]);
  });

  it("reports NO_SLOTS_LEFT when all slots are busy", () => {
    const res = diagnoseBarberDayReason({
      workingHours: BASE_HOURS,
      exceptions: [],
      slots: makeSlots([
        ["12:00", false],
        ["13:00", false],
      ]),
      requestedTime: "12:00",
    });
    expect(res.reason).toBe("SLOT_BUSY");
    expect(res.sameDayAlternatives).toEqual([]);

    const noReq = diagnoseBarberDayReason({
      workingHours: BASE_HOURS,
      exceptions: [],
      slots: makeSlots([["12:00", false]]),
    });
    expect(noReq.reason).toBe("NO_SLOTS_LEFT");
  });
});

describe("buildAlternativesKeyboard", () => {
  it("builds valid inline buttons with callback_data <= 64 bytes", () => {
    const kb = buildAlternativesKeyboard({
      sameDayAlternatives: ["14:30", "15:30", "16:00", "17:00"],
      hasOtherDays: true,
      hasOtherBarbers: true,
    });

    const buttons = kb.inline_keyboard.flat();
    const callbacks = buttons
      .map((b) => ("callback_data" in b ? b.callback_data : ""))
      .filter(Boolean);

    expect(callbacks).toContain("ai:picktime:1430");
    expect(callbacks).toContain("ai:picktime:1700");
    expect(callbacks).toContain("ai:altdays");
    expect(callbacks).toContain("ai:altbarbers");

    for (const cb of callbacks) {
      expect(Buffer.byteLength(cb, "utf8")).toBeLessThanOrEqual(64);
    }
  });
});
