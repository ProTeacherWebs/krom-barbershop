import { InlineKeyboard } from "grammy";
import { ExceptionStatus, ExceptionType } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { BookingSummary } from "@/lib/booking-service";
import {
  formatDateRuShort,
  getAvailableSlotsForBarber,
  getTashkentDayOfWeek,
  getTashkentNowParts,
  timeToMinutes,
  toDateOnlyUtc,
  type ComputedSlot,
  type ScheduleExceptionRule,
  type WorkingHoursRule,
} from "@/lib/slots";
import { formatTashkentDateTimeRu } from "@/lib/telegram-notifications";
import { formatPrice } from "@/lib/utils";

export type AvailabilityReason =
  | "AVAILABLE"
  | "VACATION"
  | "SICK_LEAVE"
  | "DAY_OFF"
  | "REGULAR_DAY_OFF"
  | "SLOT_BUSY"
  | "OUT_OF_HOURS"
  | "NO_SLOTS_LEFT";

export interface BookingDraftState {
  serviceId?: string;
  serviceName?: string;
  barberId?: string;
  barberName?: string;
  dateIso?: string;
  time?: string;
  clientName?: string;
  clientPhone?: string;
  paymentMethod?: "ON_SITE" | "PAYCOM";
}

export interface DayDiagnosisResult {
  reason: AvailabilityReason;
  messageRu: string;
  sameDayAlternatives: string[];
}

export interface DetailedAvailabilityResult {
  available: boolean;
  reason: AvailabilityReason;
  messageRu: string;
  barber: { id: string; name: string; grade: string };
  service: { id: string; name: string; durationMin: number; priceUzs: number };
  dateIso: string;
  requestedTime?: string;
  sameDayAlternatives: string[];
  alternativeDates: Array<{ dateIso: string; label: string; firstSlot: string }>;
  alternativeBarbers: Array<{
    barberId: string;
    name: string;
    grade: string;
    freeAtRequestedTime: boolean;
    nearestTime: string | null;
  }>;
}

export function diagnoseBarberDayReason(input: {
  workingHours: WorkingHoursRule | null;
  exceptions: ScheduleExceptionRule[];
  slots: ComputedSlot[];
  requestedTime?: string;
}): DayDiagnosisResult {
  const { workingHours, exceptions, slots, requestedTime } = input;
  const approved = exceptions.filter((e) => e.status === ExceptionStatus.APPROVED);

  if (approved.some((e) => e.type === ExceptionType.VACATION)) {
    return {
      reason: "VACATION",
      messageRu: "В этот день мастер находится в отпуске.",
      sameDayAlternatives: [],
    };
  }
  if (approved.some((e) => e.type === ExceptionType.SICK_LEAVE)) {
    return {
      reason: "SICK_LEAVE",
      messageRu: "В этот день мастер на больничном.",
      sameDayAlternatives: [],
    };
  }
  if (approved.some((e) => e.type === ExceptionType.DAY_OFF)) {
    return {
      reason: "DAY_OFF",
      messageRu: "В этот день у мастера выходной.",
      sameDayAlternatives: [],
    };
  }

  const hasCustomHours = approved.some(
    (e) => e.type === ExceptionType.CUSTOM_HOURS && e.startTime && e.endTime
  );
  if (!hasCustomHours && (!workingHours || !workingHours.isWorking)) {
    return {
      reason: "REGULAR_DAY_OFF",
      messageRu: "У мастера регулярный выходной в этот день недели.",
      sameDayAlternatives: [],
    };
  }

  const freeTimes = slots.filter((s) => s.available).map((s) => s.time);

  // Sort same-day alternatives by proximity to requestedTime when provided
  const sortedAlternatives = requestedTime
    ? [...freeTimes].sort((a, b) => {
        const target = timeToMinutes(requestedTime);
        return (
          Math.abs(timeToMinutes(a) - target) -
          Math.abs(timeToMinutes(b) - target)
        );
      })
    : freeTimes;

  const sameDayAlternatives = sortedAlternatives
    .slice(0, 6)
    .sort((a, b) => a.localeCompare(b));

  if (requestedTime) {
    const match = slots.find((s) => s.time === requestedTime);
    if (match?.available) {
      return {
        reason: "AVAILABLE",
        messageRu: `Время ${requestedTime} свободно.`,
        sameDayAlternatives,
      };
    }
    if (match && !match.available) {
      return {
        reason: "SLOT_BUSY",
        messageRu: `Время ${requestedTime} у мастера уже занято.`,
        sameDayAlternatives,
      };
    }
    if (freeTimes.length > 0) {
      return {
        reason: "OUT_OF_HOURS",
        messageRu: `Время ${requestedTime} не попадает в доступные рабочие окна мастера.`,
        sameDayAlternatives,
      };
    }
    return {
      reason: "NO_SLOTS_LEFT",
      messageRu: "На эту дату у мастера уже нет свободных слотов.",
      sameDayAlternatives: [],
    };
  }

  if (freeTimes.length > 0) {
    return {
      reason: "AVAILABLE",
      messageRu: "На выбранную дату есть свободное время.",
      sameDayAlternatives,
    };
  }

  return {
    reason: "NO_SLOTS_LEFT",
    messageRu: "На эту дату у мастера нет свободных слотов.",
    sameDayAlternatives: [],
  };
}

export function buildAlternativesKeyboard(params: {
  sameDayAlternatives: string[];
  hasOtherDays: boolean;
  hasOtherBarbers: boolean;
}): InlineKeyboard {
  const { sameDayAlternatives, hasOtherDays, hasOtherBarbers } = params;
  const kb = new InlineKeyboard();

  const times = sameDayAlternatives.slice(0, 6);
  times.forEach((time, idx) => {
    const compact = time.replace(":", "");
    kb.text(time, `ai:picktime:${compact}`);
    if ((idx + 1) % 3 === 0 && idx + 1 < times.length) {
      kb.row();
    }
  });

  if (hasOtherDays || hasOtherBarbers) {
    if (times.length > 0) kb.row();
    if (hasOtherDays) {
      kb.text("📅 Выбрать другой день", "ai:altdays");
    }
    if (hasOtherBarbers) {
      kb.text("💈 Выбрать другого мастера", "ai:altbarbers");
    }
  }

  return kb;
}

export async function checkBarberAvailabilityDetailed(params: {
  barberId: string;
  serviceId: string;
  dateIso: string;
  requestedTime?: string;
}): Promise<DetailedAvailabilityResult | null> {
  const { barberId, serviceId, dateIso, requestedTime } = params;

  const [barber, service] = await Promise.all([
    prisma.barber.findUnique({
      where: { id: barberId },
      include: { services: { where: { serviceId } } },
    }),
    prisma.service.findUnique({ where: { id: serviceId } }),
  ]);

  if (!barber || !barber.isActive || !service || !service.isActive) {
    return null;
  }

  const link = barber.services[0];
  const durationMin = link?.customDurationMin ?? service.durationMin;
  const priceUzs = link?.customPriceUzs ?? service.priceUzs;

  const dow = getTashkentDayOfWeek(dateIso);
  const dateOnly = toDateOnlyUtc(dateIso);

  const [workingHours, exceptions, daySlotsRes] = await Promise.all([
    prisma.workingHours.findUnique({
      where: { barberId_dayOfWeek: { barberId, dayOfWeek: dow } },
    }),
    prisma.scheduleException.findMany({
      where: {
        barberId,
        date: dateOnly,
        status: ExceptionStatus.APPROVED,
      },
    }),
    getAvailableSlotsForBarber({ barberId, durationMin, dateIso }),
  ]);

  const diagnosis = diagnoseBarberDayReason({
    workingHours,
    exceptions,
    slots: daySlotsRes.slots,
    requestedTime,
  });

  // Collect up to 6 alternative working dates in the next 14 days
  const { dateIso: todayIso } = getTashkentNowParts();
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const alternativeDates: DetailedAvailabilityResult["alternativeDates"] = [];

  for (let offset = 0; offset < 14 && alternativeDates.length < 6; offset++) {
    const dt = new Date(Date.UTC(ty, tm - 1, td + offset));
    const candIso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    if (candIso === dateIso) continue;
    const res = await getAvailableSlotsForBarber({
      barberId,
      durationMin,
      dateIso: candIso,
    });
    const first = res.slots.find((s) => s.available);
    if (first) {
      alternativeDates.push({
        dateIso: candIso,
        label: formatDateRuShort(candIso, todayIso),
        firstSlot: first.time,
      });
    }
  }

  // Find alternative active barbers who perform this service on dateIso
  const otherBarbers = await prisma.barber.findMany({
    where: {
      isActive: true,
      id: { not: barberId },
      services: { some: { serviceId } },
    },
    orderBy: { sortOrder: "asc" },
    include: { services: { where: { serviceId } } },
  });

  const altBarberChecks = await Promise.all(
    otherBarbers.map(async (b) => {
      const bDur = b.services[0]?.customDurationMin ?? service.durationMin;
      const res = await getAvailableSlotsForBarber({
        barberId: b.id,
        durationMin: bDur,
        dateIso,
      });
      const freeSlots = res.slots.filter((s) => s.available);
      if (freeSlots.length === 0) return null;
      const freeAtRequested = requestedTime
        ? freeSlots.some((s) => s.time === requestedTime)
        : false;
      return {
        barberId: b.id,
        name: b.name,
        grade: b.grade,
        freeAtRequestedTime: freeAtRequested,
        nearestTime: freeAtRequested ? requestedTime ?? freeSlots[0].time : freeSlots[0].time,
      };
    })
  );

  const alternativeBarbers = altBarberChecks
    .filter((x): x is NonNullable<typeof x> => x !== null)
    .sort((a, b) => Number(b.freeAtRequestedTime) - Number(a.freeAtRequestedTime))
    .slice(0, 6);

  return {
    available: diagnosis.reason === "AVAILABLE",
    reason: diagnosis.reason,
    messageRu: diagnosis.messageRu,
    barber: { id: barber.id, name: barber.name, grade: barber.grade },
    service: {
      id: service.id,
      name: service.name,
      durationMin,
      priceUzs,
    },
    dateIso,
    requestedTime,
    sameDayAlternatives: diagnosis.sameDayAlternatives,
    alternativeDates,
    alternativeBarbers,
  };
}

export function formatBookingSuccessMessage(booking: BookingSummary): string {
  return [
    "✅ Запись успешно оформлена — KROM Barbershop",
    "",
    `Услуга: ${booking.service.name}`,
    `Мастер: ${booking.barber.name}`,
    `Когда: ${formatTashkentDateTimeRu(new Date(booking.startsAt))}`,
    `Стоимость: ${formatPrice(booking.priceUzs)}`,
    `Номер брони: ${booking.publicToken}`,
    "",
    "Мы напомним вам за 24 часа и за 1 час до визита.",
  ].join("\n");
}
