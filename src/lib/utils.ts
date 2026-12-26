import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { BarberProfile, TimeSlot } from "@/types/barbershop";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatPrice(priceRub: number): string {
  return `${new Intl.NumberFormat("ru-RU").format(priceRub)} ₽`;
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) {
    return `${minutes} мин`;
  }
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  return rest === 0 ? `${hours} ч` : `${hours} ч ${rest} мин`;
}

export function formatYears(years: number): string {
  const mod10 = years % 10;
  const mod100 = years % 100;
  if (mod10 === 1 && mod100 !== 11) return `${years} год`;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return `${years} года`;
  return `${years} лет`;
}

export function formatPhoneInput(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  if (!digits) return "";
  let normalized = digits;
  if (normalized.startsWith("8")) {
    normalized = "7" + normalized.slice(1);
  }
  if (!normalized.startsWith("7")) {
    normalized = "7" + normalized;
  }
  normalized = normalized.slice(0, 11);

  const p1 = normalized.slice(1, 4);
  const p2 = normalized.slice(4, 7);
  const p3 = normalized.slice(7, 9);
  const p4 = normalized.slice(9, 11);

  let out = "+7";
  if (p1) out += ` (${p1}`;
  if (p1.length === 3) out += ")";
  if (p2) out += ` ${p2}`;
  if (p3) out += `-${p3}`;
  if (p4) out += `-${p4}`;
  return out;
}

export function toIsoDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function getUpcomingDates(count = 14): Array<{
  iso: string;
  dayShort: string;
  dayNum: string;
  monthShort: string;
  label: string;
  dayOfWeek: number;
}> {
  const dayNames = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
  const monthNames = [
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
  const today = new Date();
  today.setHours(12, 0, 0, 0);

  return Array.from({ length: count }, (_, idx) => {
    const d = new Date(today);
    d.setDate(today.getDate() + idx);
    const iso = toIsoDate(d);
    const dow = d.getDay();
    const label = idx === 0 ? "Сегодня" : idx === 1 ? "Завтра" : `${d.getDate()} ${monthNames[d.getMonth()]}`;
    return {
      iso,
      dayShort: idx === 0 ? "СЕГ" : idx === 1 ? "ЗАВ" : dayNames[dow].toUpperCase(),
      dayNum: String(d.getDate()).padStart(2, "0"),
      monthShort: monthNames[d.getMonth()],
      label,
      dayOfWeek: dow,
    };
  });
}

function hashSeed(input: string): number {
  let hash = 2166136261;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash);
}

/**
 * Детерминированный генератор доступных слотов для клиентской витрины Этапа 1.
 * На Этапе 3 будет заменён на серверный GET /api/slots из Neon PostgreSQL + расписания.
 */
export function generateMockSlots(
  barber: BarberProfile | null,
  dateIso: string,
  durationMin: number
): TimeSlot[] {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dateObj = new Date(y, (m || 1) - 1, d || 1, 12, 0, 0);
  const dow = dateObj.getDay();

  if (barber && !barber.workingDays.includes(dow)) {
    return [];
  }

  const startHour = barber ? parseInt(barber.workStart.split(":")[0], 10) : 10;
  const endHour = barber ? parseInt(barber.workEnd.split(":")[0], 10) : 22;
  const stepMin = durationMin >= 90 ? 60 : 30;

  const slots: TimeSlot[] = [];
  const startTotal = startHour * 60;
  const endTotal = endHour * 60 - durationMin;

  for (let mins = startTotal; mins <= endTotal; mins += stepMin) {
    // Обеденный перерыв 14:00 - 14:30 для наглядности графика
    if (mins >= 14 * 60 && mins < 14 * 60 + 30) continue;

    const hh = String(Math.floor(mins / 60)).padStart(2, "0");
    const mm = String(mins % 60).padStart(2, "0");
    const time = `${hh}:${mm}`;
    const seed = hashSeed(`${barber?.slug || "any"}:${dateIso}:${time}`);
    const available = seed % 5 !== 0;

    const period: TimeSlot["period"] =
      mins < 12 * 60 ? "morning" : mins < 17 * 60 ? "day" : "evening";

    slots.push({
      iso: `${dateIso}T${time}:00+03:00`,
      time,
      period,
      available,
    });
  }

  return slots;
}

export function generateBookingToken(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "KRM";
  for (let i = 0; i < 6; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  return result;
}
