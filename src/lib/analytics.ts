import {
  BookingStatus,
  ExceptionStatus,
  ExceptionType,
  PaymentStatus,
  ServiceCategory,
} from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getTashkentDayOfWeek,
  parseTashkentDateTime,
  TASHKENT_OFFSET_MS,
  timeToMinutes,
  toDateOnlyUtc,
} from "@/lib/slots";

export interface AnalyticsWorkingHours {
  dayOfWeek: number;
  isWorking: boolean;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

export interface AnalyticsException {
  dateIso: string; // YYYY-MM-DD
  type: ExceptionType;
  status: ExceptionStatus;
  startTime: string | null;
  endTime: string | null;
  breakStart: string | null;
  breakEnd: string | null;
}

export interface AnalyticsBarberInput {
  id: string;
  name: string;
  grade: string;
  ratingAvg: number;
  workingHours: AnalyticsWorkingHours[];
  exceptions: AnalyticsException[];
}

export interface AnalyticsBookingInput {
  id: string;
  barberId: string;
  serviceId: string;
  serviceName: string;
  serviceCategory: ServiceCategory;
  clientId: string;
  startsAt: Date;
  durationMin: number;
  priceUzs: number;
  status: BookingStatus;
  paymentStatus?: PaymentStatus;
  paymentAmountUzs?: number | null;
}

export interface ComputeAnalyticsInput {
  fromIso: string;
  toIso: string;
  barbers: AnalyticsBarberInput[];
  bookings: AnalyticsBookingInput[];
  clientLifetimeVisits: Record<string, number>;
}

export interface AnalyticsTopService {
  serviceId: string;
  name: string;
  category: ServiceCategory;
  count: number;
  completedCount: number;
  revenueUzs: number;
  sharePct: number;
}

export interface AnalyticsBarberStats {
  barberId: string;
  name: string;
  grade: string;
  ratingAvg: number;
  availableMinutes: number;
  bookedMinutes: number;
  utilizationPct: number;
  bookingsCount: number;
  completedCount: number;
  actualRevenueUzs: number;
  forecastRevenueUzs: number;
}

export interface AnalyticsHeatmapCell {
  dayIndex: number; // 1=Mon ... 6=Sat, 0=Sun
  dayLabel: string;
  hour: number; // 10..21
  count: number;
}

export interface AnalyticsDailyPoint {
  date: string;
  label: string;
  totalBookings: number;
  actualRevenueUzs: number;
  forecastRevenueUzs: number;
}

export interface AdminAnalyticsResult {
  period: {
    from: string;
    to: string;
    daysCount: number;
  };
  summary: {
    totalBookings: number;
    completedCount: number;
    confirmedCount: number;
    pendingCount: number;
    cancelledCount: number;
    noShowCount: number;
    actualRevenueUzs: number;
    forecastRevenueUzs: number;
    totalProjectedRevenueUzs: number;
    paidCount: number;
    paidRevenueUzs: number;
    averageCheckUzs: number;
    cancellationRatePct: number;
    noShowRatePct: number;
  };
  retention: {
    totalClients: number;
    returningClients: number;
    retentionRatePct: number;
  };
  topServices: AnalyticsTopService[];
  barberUtilization: AnalyticsBarberStats[];
  heatmap: {
    days: Array<{ dayIndex: number; label: string }>;
    hours: number[];
    cells: AnalyticsHeatmapCell[];
    maxCount: number;
  };
  dailySeries: AnalyticsDailyPoint[];
}

const HEATMAP_DAYS: Array<{ dayIndex: number; label: string }> = [
  { dayIndex: 1, label: "Пн" },
  { dayIndex: 2, label: "Вт" },
  { dayIndex: 3, label: "Ср" },
  { dayIndex: 4, label: "Чт" },
  { dayIndex: 5, label: "Пт" },
  { dayIndex: 6, label: "Сб" },
  { dayIndex: 0, label: "Вс" },
];

const HEATMAP_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

function roundPct(value: number): number {
  return Math.round(value * 10) / 10;
}

function clampIntervalMinutes(
  start: number,
  end: number,
  min: number,
  max: number
): number {
  const s = Math.max(start, min);
  const e = Math.min(end, max);
  return e > s ? e - s : 0;
}

function dateToTashkentIso(date: Date): { dateIso: string; dayOfWeek: number; hour: number } {
  const shifted = new Date(date.getTime() + TASHKENT_OFFSET_MS);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return {
    dateIso: `${y}-${m}-${d}`,
    dayOfWeek: shifted.getUTCDay(),
    hour: shifted.getUTCHours(),
  };
}

function formatDayShortLabel(dateIso: string): string {
  const [, m, d] = dateIso.split("-");
  return `${d}.${m}`;
}

export function enumerateDatesInclusive(fromIso: string, toIso: string): string[] {
  const [fy, fm, fd] = fromIso.split("-").map(Number);
  const [ty, tm, td] = toIso.split("-").map(Number);
  const start = Date.UTC(fy, (fm || 1) - 1, fd || 1);
  const end = Date.UTC(ty, (tm || 1) - 1, td || 1);

  if (Number.isNaN(start) || Number.isNaN(end) || end < start) {
    return [];
  }

  const result: string[] = [];
  const maxDays = 366;
  for (let i = 0; i < maxDays; i++) {
    const cur = start + i * 86_400_000;
    if (cur > end) break;
    const dt = new Date(cur);
    const y = dt.getUTCFullYear();
    const m = String(dt.getUTCMonth() + 1).padStart(2, "0");
    const d = String(dt.getUTCDate()).padStart(2, "0");
    result.push(`${y}-${m}-${d}`);
  }
  return result;
}

export function computeBarberAvailableMinutesForDay(
  workingHours: Omit<AnalyticsWorkingHours, "dayOfWeek"> | null,
  exceptions: Array<Omit<AnalyticsException, "dateIso">>
): number {
  const approved = exceptions.filter((e) => e.status === ExceptionStatus.APPROVED);

  const hasBlockingDay = approved.some(
    (e) =>
      e.type === ExceptionType.DAY_OFF ||
      e.type === ExceptionType.VACATION ||
      e.type === ExceptionType.SICK_LEAVE
  );
  if (hasBlockingDay) return 0;

  const customHours = approved.find(
    (e) => e.type === ExceptionType.CUSTOM_HOURS && e.startTime && e.endTime
  );

  let workStartStr: string;
  let workEndStr: string;
  let breakStartStr: string | null = null;
  let breakEndStr: string | null = null;

  if (customHours && customHours.startTime && customHours.endTime) {
    workStartStr = customHours.startTime;
    workEndStr = customHours.endTime;
    breakStartStr = customHours.breakStart;
    breakEndStr = customHours.breakEnd;
  } else {
    if (!workingHours || !workingHours.isWorking) return 0;
    workStartStr = workingHours.startTime;
    workEndStr = workingHours.endTime;
    breakStartStr = workingHours.breakStart;
    breakEndStr = workingHours.breakEnd;
  }

  const workStart = timeToMinutes(workStartStr);
  const workEnd = timeToMinutes(workEndStr);
  if (workEnd <= workStart) return 0;

  // Merge break intervals to avoid double-subtracting overlapping breaks
  const breaks: Array<[number, number]> = [];
  if (breakStartStr && breakEndStr) {
    const bs = Math.max(workStart, timeToMinutes(breakStartStr));
    const be = Math.min(workEnd, timeToMinutes(breakEndStr));
    if (be > bs) breaks.push([bs, be]);
  }
  for (const ex of approved) {
    if (ex.type === ExceptionType.EXTRA_BREAK && ex.breakStart && ex.breakEnd) {
      const bs = Math.max(workStart, timeToMinutes(ex.breakStart));
      const be = Math.min(workEnd, timeToMinutes(ex.breakEnd));
      if (be > bs) breaks.push([bs, be]);
    }
  }

  let totalBreak = 0;
  if (breaks.length > 0) {
    breaks.sort((a, b) => a[0] - b[0]);
    let [curS, curE] = breaks[0];
    for (let i = 1; i < breaks.length; i++) {
      const [ns, ne] = breaks[i];
      if (ns <= curE) {
        curE = Math.max(curE, ne);
      } else {
        totalBreak += clampIntervalMinutes(curS, curE, workStart, workEnd);
        curS = ns;
        curE = ne;
      }
    }
    totalBreak += clampIntervalMinutes(curS, curE, workStart, workEnd);
  }

  return Math.max(0, workEnd - workStart - totalBreak);
}

export function computeAdminAnalyticsFromData(
  input: ComputeAnalyticsInput
): AdminAnalyticsResult {
  const { fromIso, toIso, barbers, bookings, clientLifetimeVisits } = input;
  const dates = enumerateDatesInclusive(fromIso, toIso);

  let completedCount = 0;
  let confirmedCount = 0;
  let pendingCount = 0;
  let cancelledCount = 0;
  let noShowCount = 0;
  let actualRevenueUzs = 0;
  let forecastRevenueUzs = 0;
  let paidCount = 0;
  let paidRevenueUzs = 0;

  const periodClients = new Set<string>();
  const serviceMap = new Map<
    string,
    {
      serviceId: string;
      name: string;
      category: ServiceCategory;
      count: number;
      completedCount: number;
      revenueUzs: number;
    }
  >();

  const barberStatsMap = new Map<string, AnalyticsBarberStats>();
  for (const barber of barbers) {
    let availableMinutes = 0;
    const whByDow = new Map<number, AnalyticsWorkingHours>();
    for (const wh of barber.workingHours) {
      whByDow.set(wh.dayOfWeek, wh);
    }
    const exByDate = new Map<string, AnalyticsException[]>();
    for (const ex of barber.exceptions) {
      const list = exByDate.get(ex.dateIso) ?? [];
      list.push(ex);
      exByDate.set(ex.dateIso, list);
    }

    for (const d of dates) {
      const dow = getTashkentDayOfWeek(d);
      availableMinutes += computeBarberAvailableMinutesForDay(
        whByDow.get(dow) ?? null,
        exByDate.get(d) ?? []
      );
    }

    barberStatsMap.set(barber.id, {
      barberId: barber.id,
      name: barber.name,
      grade: barber.grade,
      ratingAvg: barber.ratingAvg,
      availableMinutes,
      bookedMinutes: 0,
      utilizationPct: 0,
      bookingsCount: 0,
      completedCount: 0,
      actualRevenueUzs: 0,
      forecastRevenueUzs: 0,
    });
  }

  const dailyMap = new Map<string, AnalyticsDailyPoint>();
  for (const d of dates) {
    dailyMap.set(d, {
      date: d,
      label: formatDayShortLabel(d),
      totalBookings: 0,
      actualRevenueUzs: 0,
      forecastRevenueUzs: 0,
    });
  }

  const heatCounts = new Map<string, number>();

  for (const b of bookings) {
    if (b.paymentStatus === PaymentStatus.PAID) {
      paidCount += 1;
      paidRevenueUzs += b.paymentAmountUzs ?? b.priceUzs;
    }

    const tParts = dateToTashkentIso(b.startsAt);
    const dayPoint = dailyMap.get(tParts.dateIso);
    if (dayPoint) {
      dayPoint.totalBookings += 1;
    }

    const bStat = barberStatsMap.get(b.barberId);

    switch (b.status) {
      case BookingStatus.COMPLETED:
        completedCount += 1;
        actualRevenueUzs += b.priceUzs;
        if (dayPoint) dayPoint.actualRevenueUzs += b.priceUzs;
        periodClients.add(b.clientId);
        if (bStat) {
          bStat.bookingsCount += 1;
          bStat.completedCount += 1;
          bStat.bookedMinutes += b.durationMin;
          bStat.actualRevenueUzs += b.priceUzs;
        }
        break;
      case BookingStatus.CONFIRMED:
        confirmedCount += 1;
        forecastRevenueUzs += b.priceUzs;
        if (dayPoint) dayPoint.forecastRevenueUzs += b.priceUzs;
        periodClients.add(b.clientId);
        if (bStat) {
          bStat.bookingsCount += 1;
          bStat.bookedMinutes += b.durationMin;
          bStat.forecastRevenueUzs += b.priceUzs;
        }
        break;
      case BookingStatus.PENDING:
        pendingCount += 1;
        forecastRevenueUzs += b.priceUzs;
        if (dayPoint) dayPoint.forecastRevenueUzs += b.priceUzs;
        if (bStat) {
          bStat.bookingsCount += 1;
          bStat.bookedMinutes += b.durationMin;
          bStat.forecastRevenueUzs += b.priceUzs;
        }
        break;
      case BookingStatus.CANCELLED:
        cancelledCount += 1;
        break;
      case BookingStatus.NO_SHOW:
        noShowCount += 1;
        break;
    }

    // Top services & heatmap consider active/completed bookings
    if (
      b.status === BookingStatus.COMPLETED ||
      b.status === BookingStatus.CONFIRMED ||
      b.status === BookingStatus.PENDING
    ) {
      const existingSvc = serviceMap.get(b.serviceId);
      if (existingSvc) {
        existingSvc.count += 1;
        if (b.status === BookingStatus.COMPLETED) {
          existingSvc.completedCount += 1;
        }
        existingSvc.revenueUzs += b.priceUzs;
      } else {
        serviceMap.set(b.serviceId, {
          serviceId: b.serviceId,
          name: b.serviceName,
          category: b.serviceCategory,
          count: 1,
          completedCount: b.status === BookingStatus.COMPLETED ? 1 : 0,
          revenueUzs: b.priceUzs,
        });
      }

      if (tParts.hour >= 10 && tParts.hour <= 21) {
        const key = `${tParts.dayOfWeek}:${tParts.hour}`;
        heatCounts.set(key, (heatCounts.get(key) ?? 0) + 1);
      }
    }
  }

  const totalBookings = bookings.length;
  const totalProjectedRevenueUzs = actualRevenueUzs + forecastRevenueUzs;
  const avgBaseCount =
    completedCount > 0 ? completedCount : completedCount + confirmedCount + pendingCount;
  const avgBaseRev =
    completedCount > 0 ? actualRevenueUzs : totalProjectedRevenueUzs;
  const averageCheckUzs = avgBaseCount > 0 ? Math.round(avgBaseRev / avgBaseCount) : 0;

  const cancellationRatePct =
    totalBookings > 0 ? roundPct((cancelledCount / totalBookings) * 100) : 0;
  const noShowRatePct =
    totalBookings > 0 ? roundPct((noShowCount / totalBookings) * 100) : 0;

  const totalClients = periodClients.size;
  let returningClients = 0;
  for (const clientId of periodClients) {
    if ((clientLifetimeVisits[clientId] ?? 0) >= 2) {
      returningClients += 1;
    }
  }
  const retentionRatePct =
    totalClients > 0 ? roundPct((returningClients / totalClients) * 100) : 0;

  const totalServicesRevenue = Array.from(serviceMap.values()).reduce(
    (sum, s) => sum + s.revenueUzs,
    0
  );
  const topServices: AnalyticsTopService[] = Array.from(serviceMap.values())
    .sort((a, b) => b.revenueUzs - a.revenueUzs || b.count - a.count)
    .map((s) => ({
      ...s,
      sharePct:
        totalServicesRevenue > 0
          ? roundPct((s.revenueUzs / totalServicesRevenue) * 100)
          : 0,
    }));

  const barberUtilization = Array.from(barberStatsMap.values())
    .map((s) => ({
      ...s,
      utilizationPct:
        s.availableMinutes > 0
          ? roundPct(Math.min(100, (s.bookedMinutes / s.availableMinutes) * 100))
          : 0,
    }))
    .sort(
      (a, b) =>
        b.utilizationPct - a.utilizationPct ||
        b.actualRevenueUzs - a.actualRevenueUzs
    );

  const cells: AnalyticsHeatmapCell[] = [];
  let maxCount = 0;
  for (const day of HEATMAP_DAYS) {
    for (const hour of HEATMAP_HOURS) {
      const count = heatCounts.get(`${day.dayIndex}:${hour}`) ?? 0;
      if (count > maxCount) maxCount = count;
      cells.push({
        dayIndex: day.dayIndex,
        dayLabel: day.label,
        hour,
        count,
      });
    }
  }

  return {
    period: {
      from: fromIso,
      to: toIso,
      daysCount: dates.length,
    },
    summary: {
      totalBookings,
      completedCount,
      confirmedCount,
      pendingCount,
      cancelledCount,
      noShowCount,
      actualRevenueUzs,
      forecastRevenueUzs,
      totalProjectedRevenueUzs,
      paidCount,
      paidRevenueUzs,
      averageCheckUzs,
      cancellationRatePct,
      noShowRatePct,
    },
    retention: {
      totalClients,
      returningClients,
      retentionRatePct,
    },
    topServices,
    barberUtilization,
    heatmap: {
      days: HEATMAP_DAYS,
      hours: HEATMAP_HOURS,
      cells,
      maxCount,
    },
    dailySeries: Array.from(dailyMap.values()),
  };
}

export async function getAdminAnalytics(params: {
  fromIso: string;
  toIso: string;
  barberId?: string;
}): Promise<AdminAnalyticsResult> {
  const { fromIso, toIso, barberId } = params;
  const fromStart = parseTashkentDateTime(fromIso, "00:00");
  const toEndExclusive = new Date(
    parseTashkentDateTime(toIso, "00:00").getTime() + 24 * 60 * 60 * 1000
  );
  const fromDateOnly = toDateOnlyUtc(fromIso);
  const toDateOnly = toDateOnlyUtc(toIso);

  const [barbersRaw, bookingsRaw] = await Promise.all([
    prisma.barber.findMany({
      where: {
        ...(barberId ? { id: barberId } : {}),
      },
      orderBy: { sortOrder: "asc" },
      include: {
        workingHours: true,
        exceptions: {
          where: {
            date: { gte: fromDateOnly, lte: toDateOnly },
            status: ExceptionStatus.APPROVED,
          },
        },
      },
    }),
    prisma.booking.findMany({
      where: {
        ...(barberId ? { barberId } : {}),
        startsAt: { gte: fromStart, lt: toEndExclusive },
      },
      include: {
        service: { select: { id: true, name: true, category: true } },
      },
    }),
  ]);

  const clientIds = Array.from(new Set(bookingsRaw.map((b) => b.clientId)));
  const lifetimeRows =
    clientIds.length > 0
      ? await prisma.booking.groupBy({
          by: ["clientId"],
          where: {
            clientId: { in: clientIds },
            status: { in: [BookingStatus.COMPLETED, BookingStatus.CONFIRMED] },
          },
          _count: { id: true },
        })
      : [];

  const clientLifetimeVisits: Record<string, number> = {};
  for (const row of lifetimeRows) {
    clientLifetimeVisits[row.clientId] = row._count.id;
  }

  return computeAdminAnalyticsFromData({
    fromIso,
    toIso,
    barbers: barbersRaw.map((b) => ({
      id: b.id,
      name: b.name,
      grade: b.grade,
      ratingAvg: b.ratingAvg,
      workingHours: b.workingHours.map((wh) => ({
        dayOfWeek: wh.dayOfWeek,
        isWorking: wh.isWorking,
        startTime: wh.startTime,
        endTime: wh.endTime,
        breakStart: wh.breakStart,
        breakEnd: wh.breakEnd,
      })),
      exceptions: b.exceptions.map((ex) => ({
        dateIso: ex.date.toISOString().slice(0, 10),
        type: ex.type,
        status: ex.status,
        startTime: ex.startTime,
        endTime: ex.endTime,
        breakStart: ex.breakStart,
        breakEnd: ex.breakEnd,
      })),
    })),
    bookings: bookingsRaw.map((b) => ({
      id: b.id,
      barberId: b.barberId,
      serviceId: b.serviceId,
      serviceName: b.service.name,
      serviceCategory: b.service.category,
      clientId: b.clientId,
      startsAt: b.startsAt,
      durationMin: b.durationMin,
      priceUzs: b.priceUzs,
      status: b.status,
      paymentStatus: b.paymentStatus,
      paymentAmountUzs: b.paymentAmountUzs,
    })),
    clientLifetimeVisits,
  });
}
