import {
  BookingStatus,
  ExceptionStatus,
  ExceptionType,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";

export const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;
export const TASHKENT_OFFSET_STR = "+05:00";

export interface WorkingHoursRule {
  isWorking: boolean;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

export interface ScheduleExceptionRule {
  type: ExceptionType;
  status: ExceptionStatus;
  startTime: string | null;
  endTime: string | null;
  breakStart: string | null;
  breakEnd: string | null;
}

export interface BookingInterval {
  startsAt: Date;
  endsAt: Date;
  status: BookingStatus;
}

export interface ComputedSlot {
  iso: string;
  time: string;
  period: "morning" | "day" | "evening";
  available: boolean;
  availableBarberIds?: string[];
}

export interface ComputeDaySlotsInput {
  dateIso: string; // YYYY-MM-DD in Asia/Tashkent
  durationMin: number;
  stepMin?: number;
  workingHours: WorkingHoursRule | null;
  exceptions: ScheduleExceptionRule[];
  activeBookings: BookingInterval[];
  now?: Date;
  minLeadMinutes?: number;
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function minutesToTime(total: number): string {
  const hh = String(Math.floor(total / 60)).padStart(2, "0");
  const mm = String(total % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function parseTashkentDateTime(dateIso: string, timeHHmm: string): Date {
  return new Date(`${dateIso}T${timeHHmm}:00${TASHKENT_OFFSET_STR}`);
}

export function getTashkentNowParts(now: Date = new Date()): {
  dateIso: string;
  minutesOfDay: number;
} {
  const shifted = new Date(now.getTime() + TASHKENT_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const minutesOfDay = shifted.getUTCHours() * 60 + shifted.getUTCMinutes();
  return { dateIso: `${y}-${m}-${d}`, minutesOfDay };
}

export function getTashkentDayOfWeek(dateIso: string): number {
  const [y, m, d] = dateIso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1)).getUTCDay();
}

export function toDateOnlyUtc(dateIso: string): Date {
  const [y, m, d] = dateIso.split("-").map(Number);
  return new Date(Date.UTC(y, (m || 1) - 1, d || 1));
}

export function formatDateRuShort(dateIso: string, todayIso?: string): string {
  const today = todayIso ?? getTashkentNowParts().dateIso;
  if (dateIso === today) return "Сегодня";

  const [ty, tm, td] = today.split("-").map(Number);
  const [y, m, d] = dateIso.split("-").map(Number);
  const diffDays = Math.round(
    (Date.UTC(y, m - 1, d) - Date.UTC(ty, tm - 1, td)) / 86_400_000
  );
  if (diffDays === 1) return "Завтра";

  const months = [
    "янв",
    "фев",
    "мар",
    "апр",
    "май",
    "июн",
    "июл",
    "авг",
    "сен",
    "окт",
    "ноя",
    "дек",
  ];
  return `${d} ${months[(m - 1) % 12]}`;
}

export function computeDaySlots(input: ComputeDaySlotsInput): {
  isDayOff: boolean;
  slots: ComputedSlot[];
} {
  const {
    dateIso,
    durationMin,
    stepMin = 30,
    workingHours,
    exceptions,
    activeBookings,
    now = new Date(),
    minLeadMinutes = 30,
  } = input;

  const approved = exceptions.filter((e) => e.status === ExceptionStatus.APPROVED);

  // Полный выходной / отпуск / больничный
  const hasBlockingDay = approved.some(
    (e) =>
      e.type === ExceptionType.DAY_OFF ||
      e.type === ExceptionType.VACATION ||
      e.type === ExceptionType.SICK_LEAVE
  );
  if (hasBlockingDay) {
    return { isDayOff: true, slots: [] };
  }

  // Разовое изменение часов работы (может включать смену в обычный выходной)
  const customHours = approved.find(
    (e) => e.type === ExceptionType.CUSTOM_HOURS && e.startTime && e.endTime
  );

  let workStartStr: string;
  let workEndStr: string;
  let regularBreakStart: string | null = null;
  let regularBreakEnd: string | null = null;

  if (customHours && customHours.startTime && customHours.endTime) {
    workStartStr = customHours.startTime;
    workEndStr = customHours.endTime;
    regularBreakStart = customHours.breakStart;
    regularBreakEnd = customHours.breakEnd;
  } else {
    if (!workingHours || !workingHours.isWorking) {
      return { isDayOff: true, slots: [] };
    }
    workStartStr = workingHours.startTime;
    workEndStr = workingHours.endTime;
    regularBreakStart = workingHours.breakStart;
    regularBreakEnd = workingHours.breakEnd;
  }

  const workStart = timeToMinutes(workStartStr);
  const workEnd = timeToMinutes(workEndStr);
  if (workEnd - workStart < durationMin) {
    return { isDayOff: false, slots: [] };
  }

  // Сбор всех занятых интервалов в минутах относительно начала дня Asia/Tashkent
  const blocked: Array<{ start: number; end: number }> = [];

  if (regularBreakStart && regularBreakEnd) {
    const bs = timeToMinutes(regularBreakStart);
    const be = timeToMinutes(regularBreakEnd);
    if (be > bs) blocked.push({ start: bs, end: be });
  }

  for (const ex of approved) {
    if (ex.type === ExceptionType.EXTRA_BREAK && ex.breakStart && ex.breakEnd) {
      const bs = timeToMinutes(ex.breakStart);
      const be = timeToMinutes(ex.breakEnd);
      if (be > bs) blocked.push({ start: bs, end: be });
    }
  }

  const dayStartMs = parseTashkentDateTime(dateIso, "00:00").getTime();
  for (const booking of activeBookings) {
    if (
      booking.status !== BookingStatus.PENDING &&
      booking.status !== BookingStatus.CONFIRMED
    ) {
      continue;
    }
    const startMin = (booking.startsAt.getTime() - dayStartMs) / 60_000;
    const endMin = (booking.endsAt.getTime() - dayStartMs) / 60_000;
    if (endMin > 0 && startMin < 24 * 60) {
      blocked.push({ start: startMin, end: endMin });
    }
  }

  const nowParts = getTashkentNowParts(now);
  if (dateIso < nowParts.dateIso) {
    return { isDayOff: false, slots: [] };
  }
  const isToday = dateIso === nowParts.dateIso;

  const slots: ComputedSlot[] = [];

  for (let start = workStart; start <= workEnd - durationMin; start += stepMin) {
    if (isToday && start < nowParts.minutesOfDay + minLeadMinutes) {
      continue;
    }
    const end = start + durationMin;
    const overlaps = blocked.some((b) => start < b.end && end > b.start);
    const time = minutesToTime(start);
    const period: ComputedSlot["period"] =
      start < 12 * 60 ? "morning" : start < 17 * 60 ? "day" : "evening";

    slots.push({
      iso: `${dateIso}T${time}:00${TASHKENT_OFFSET_STR}`,
      time,
      period,
      available: !overlaps,
    });
  }

  return { isDayOff: false, slots };
}

export async function getAvailableSlotsForBarber(params: {
  barberId: string;
  durationMin: number;
  dateIso: string;
  now?: Date;
  minLeadMinutes?: number;
}): Promise<{ isDayOff: boolean; slots: ComputedSlot[] }> {
  const { barberId, durationMin, dateIso, now, minLeadMinutes } = params;
  const dow = getTashkentDayOfWeek(dateIso);
  const dateOnly = toDateOnlyUtc(dateIso);
  const dayStart = parseTashkentDateTime(dateIso, "00:00");
  const dayEnd = new Date(dayStart.getTime() + 24 * 60 * 60 * 1000);

  const [workingHours, exceptions, activeBookings] = await Promise.all([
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
    prisma.booking.findMany({
      where: {
        barberId,
        startsAt: { lt: dayEnd },
        endsAt: { gt: dayStart },
        OR: [
          { status: BookingStatus.CONFIRMED },
          {
            status: BookingStatus.PENDING,
            OR: [{ expiresAt: null }, { expiresAt: { gt: now ?? new Date() } }],
          },
        ],
      },
      select: { startsAt: true, endsAt: true, status: true },
    }),
  ]);

  const stepMin = durationMin >= 90 ? 60 : 30;
  return computeDaySlots({
    dateIso,
    durationMin,
    stepMin,
    workingHours,
    exceptions,
    activeBookings,
    now,
    minLeadMinutes,
  });
}

export async function getAvailableSlots(params: {
  serviceId?: string;
  serviceSlug?: string;
  barberId?: string;
  barberSlug?: string;
  dateIso: string;
  now?: Date;
  minLeadMinutes?: number;
}): Promise<{
  date: string;
  isDayOff: boolean;
  slots: ComputedSlot[];
  service: { id: string; slug: string; name: string; durationMin: number; priceUzs: number } | null;
}> {
  const { serviceId, serviceSlug, barberId, barberSlug, dateIso, now, minLeadMinutes } = params;

  const service = serviceId
    ? await prisma.service.findUnique({ where: { id: serviceId } })
    : serviceSlug
      ? await prisma.service.findUnique({ where: { slug: serviceSlug } })
      : null;

  const baseDuration = service?.durationMin ?? 60;
  const serviceInfo = service
    ? {
        id: service.id,
        slug: service.slug,
        name: service.name,
        durationMin: service.durationMin,
        priceUzs: service.priceUzs,
      }
    : null;

  const isAnyBarber = !barberId && (!barberSlug || barberSlug === "any");

  if (!isAnyBarber) {
    const barber = barberId
      ? await prisma.barber.findUnique({
          where: { id: barberId },
          include: service
            ? { services: { where: { serviceId: service.id } } }
            : undefined,
        })
      : await prisma.barber.findUnique({
          where: { slug: barberSlug },
          include: service
            ? { services: { where: { serviceId: service.id } } }
            : undefined,
        });

    if (!barber || !barber.isActive) {
      return { date: dateIso, isDayOff: true, slots: [], service: serviceInfo };
    }

    const customDuration =
      service && "services" in barber && Array.isArray(barber.services)
        ? barber.services[0]?.customDurationMin
        : null;

    const result = await getAvailableSlotsForBarber({
      barberId: barber.id,
      durationMin: customDuration ?? baseDuration,
      dateIso,
      now,
      minLeadMinutes,
    });

    return {
      date: dateIso,
      isDayOff: result.isDayOff,
      slots: result.slots.map((s) => ({
        ...s,
        availableBarberIds: s.available ? [barber.id] : [],
      })),
      service: serviceInfo,
    };
  }

  // Режим «Любой доступный мастер»
  const barbers = await prisma.barber.findMany({
    where: {
      isActive: true,
      ...(service ? { services: { some: { serviceId: service.id } } } : {}),
    },
    orderBy: { sortOrder: "asc" },
    include: service
      ? { services: { where: { serviceId: service.id } } }
      : undefined,
  });

  if (barbers.length === 0) {
    return { date: dateIso, isDayOff: true, slots: [], service: serviceInfo };
  }

  const perBarber = await Promise.all(
    barbers.map(async (b) => {
      const customDuration =
        service && "services" in b && Array.isArray(b.services)
          ? b.services[0]?.customDurationMin
          : null;
      const res = await getAvailableSlotsForBarber({
        barberId: b.id,
        durationMin: customDuration ?? baseDuration,
        dateIso,
        now,
        minLeadMinutes,
      });
      return { barberId: b.id, ...res };
    })
  );

  const merged = new Map<string, ComputedSlot>();
  let allDaysOff = true;

  for (const entry of perBarber) {
    if (!entry.isDayOff) allDaysOff = false;
    for (const slot of entry.slots) {
      const existing = merged.get(slot.time);
      if (!existing) {
        merged.set(slot.time, {
          ...slot,
          availableBarberIds: slot.available ? [entry.barberId] : [],
        });
      } else {
        if (slot.available) {
          existing.available = true;
          existing.availableBarberIds = [
            ...(existing.availableBarberIds ?? []),
            entry.barberId,
          ];
        }
      }
    }
  }

  const slots = Array.from(merged.values()).sort((a, b) =>
    a.time.localeCompare(b.time)
  );

  return {
    date: dateIso,
    isDayOff: allDaysOff,
    slots,
    service: serviceInfo,
  };
}

export async function getNearestSlotForBarber(
  barberId: string,
  durationMin = 60,
  horizonDays = 14
): Promise<{ label: string; dateOffset: number; time: string } | null> {
  const now = new Date();
  const { dateIso: todayIso } = getTashkentNowParts(now);
  const [ty, tm, td] = todayIso.split("-").map(Number);

  for (let offset = 0; offset < horizonDays; offset++) {
    const dt = new Date(Date.UTC(ty, tm - 1, td + offset));
    const dateIso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    const res = await getAvailableSlotsForBarber({
      barberId,
      durationMin,
      dateIso,
      now,
    });
    const first = res.slots.find((s) => s.available);
    if (first) {
      const dayLabel = formatDateRuShort(dateIso, todayIso);
      return {
        label: `${dayLabel}, ${first.time}`,
        dateOffset: offset,
        time: first.time,
      };
    }
  }

  return null;
}
