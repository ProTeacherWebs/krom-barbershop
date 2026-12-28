"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Calendar,
  Check,
  Clock,
  Plus,
  RefreshCw,
  Search,
  Table2,
  UserX,
  X,
  XCircle,
} from "lucide-react";
import { cn, formatDuration, formatPhoneInput, formatPrice } from "@/lib/utils";

type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
type BookingSource = "WEB" | "TELEGRAM" | "ADMIN";
type PaymentStatus = "UNPAID" | "PENDING" | "PAID" | "FAILED" | "REFUNDED";

interface BookingRow {
  id: string;
  publicToken: string;
  status: BookingStatus;
  source: BookingSource;
  paymentStatus: PaymentStatus;
  paymentProvider: string | null;
  startsAt: string;
  endsAt: string;
  priceUzs: number;
  durationMin: number;
  clientComment: string | null;
  barber: { id: string; name: string; slug: string; grade: string };
  service: { id: string; name: string; slug: string; durationMin: number; priceUzs: number };
  client: { id: string; name: string; phone: string };
}

interface BarberOption {
  id: string;
  name: string;
  slug: string;
  grade: string;
  isActive: boolean;
}

interface ServiceOption {
  id: string;
  name: string;
  slug: string;
  durationMin: number;
  priceUzs: number;
  isActive: boolean;
}

interface SlotItem {
  iso: string;
  time: string;
  period: "morning" | "day" | "evening";
  available: boolean;
}

const STATUS_META: Record<BookingStatus, { label: string; cls: string }> = {
  PENDING: {
    label: "Ожидает",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  },
  CONFIRMED: {
    label: "Подтверждена",
    cls: "border-[#C9A96E]/50 bg-[#C9A96E]/12 text-[#E0C794]",
  },
  COMPLETED: {
    label: "Завершена",
    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  },
  CANCELLED: {
    label: "Отменена",
    cls: "border-white/15 bg-white/[0.04] text-[#9A968E]",
  },
  NO_SHOW: {
    label: "Неявка",
    cls: "border-red-500/40 bg-red-500/10 text-red-200",
  },
};

const SOURCE_LABELS: Record<BookingSource, string> = {
  WEB: "Сайт",
  TELEGRAM: "Telegram",
  ADMIN: "Админ",
};

function getTodayIso(): string {
  const shifted = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function shiftIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function formatTashkentDateTime(iso: string): { dateIso: string; dateLabel: string; time: string; hour: number } {
  const shifted = new Date(new Date(iso).getTime() + 5 * 60 * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return {
    dateIso: `${y}-${m}-${d}`,
    dateLabel: `${d}.${m}.${y}`,
    time: `${hh}:${mm}`,
    hour: shifted.getUTCHours(),
  };
}

const CALENDAR_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

export function BookingsManager() {
  const today = getTodayIso();
  const [viewMode, setViewMode] = useState<"table" | "calendar">("table");
  const [from, setFrom] = useState(() => shiftIso(today, -7));
  const [to, setTo] = useState(() => shiftIso(today, 14));
  const [calendarDate, setCalendarDate] = useState(() => today);
  const [barberFilter, setBarberFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [searchQuery, setSearchQuery] = useState("");

  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [barbers, setBarbers] = useState<BarberOption[]>([]);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [createServiceId, setCreateServiceId] = useState("");
  const [createBarberId, setCreateBarberId] = useState("");
  const [createDate, setCreateDate] = useState(today);
  const [createTime, setCreateTime] = useState("");
  const [createSlots, setCreateSlots] = useState<SlotItem[]>([]);
  const [createSlotsLoading, setCreateSlotsLoading] = useState(false);
  const [createClientName, setCreateClientName] = useState("");
  const [createClientPhone, setCreateClientPhone] = useState("");
  const [createComment, setCreateComment] = useState("");
  const [createError, setCreateError] = useState<string | null>(null);
  const [createSubmitting, setCreateSubmitting] = useState(false);

  // Reschedule modal state
  const [rescheduleTarget, setRescheduleTarget] = useState<BookingRow | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState(today);
  const [rescheduleBarberId, setRescheduleBarberId] = useState("");
  const [rescheduleTime, setRescheduleTime] = useState("");
  const [rescheduleSlots, setRescheduleSlots] = useState<SlotItem[]>([]);
  const [rescheduleSlotsLoading, setRescheduleSlotsLoading] = useState(false);
  const [rescheduleError, setRescheduleError] = useState<string | null>(null);
  const [rescheduleSubmitting, setRescheduleSubmitting] = useState(false);

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (viewMode === "calendar") {
        qs.set("from", calendarDate);
        qs.set("to", calendarDate);
      } else {
        if (from) qs.set("from", from);
        if (to) qs.set("to", to);
      }
      if (barberFilter) qs.set("barberId", barberFilter);
      if (statusFilter) qs.set("status", statusFilter);
      if (sourceFilter) qs.set("source", sourceFilter);
      if (searchQuery.trim()) qs.set("q", searchQuery.trim());

      const res = await fetch(`/api/admin/bookings?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить записи");
        return;
      }
      setBookings(data.bookings ?? []);
      setBarbers(data.barbers ?? []);
      setServices(data.services ?? []);
    } catch {
      setError("Ошибка сети при загрузке записей");
    } finally {
      setLoading(false);
    }
  }, [viewMode, calendarDate, from, to, barberFilter, statusFilter, sourceFilter, searchQuery]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  // Fetch slots for create modal
  useEffect(() => {
    if (!createOpen || !createServiceId || !createDate) return;
    let active = true;
    setCreateSlotsLoading(true);
    setCreateTime("");
    const qs = new URLSearchParams({
      date: createDate,
      serviceId: createServiceId,
    });
    if (createBarberId) qs.set("barberId", createBarberId);

    fetch(`/api/slots?${qs.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setCreateSlots(data.slots ?? []);
      })
      .catch(() => {
        if (!active) return;
        setCreateSlots([]);
      })
      .finally(() => {
        if (active) setCreateSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [createOpen, createServiceId, createBarberId, createDate]);

  // Fetch slots for reschedule modal
  useEffect(() => {
    if (!rescheduleTarget || !rescheduleDate || !rescheduleBarberId) return;
    let active = true;
    setRescheduleSlotsLoading(true);
    setRescheduleTime("");
    const qs = new URLSearchParams({
      date: rescheduleDate,
      serviceId: rescheduleTarget.service.id,
      barberId: rescheduleBarberId,
    });

    fetch(`/api/slots?${qs.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setRescheduleSlots(data.slots ?? []);
      })
      .catch(() => {
        if (!active) return;
        setRescheduleSlots([]);
      })
      .finally(() => {
        if (active) setRescheduleSlotsLoading(false);
      });
    return () => {
      active = false;
    };
  }, [rescheduleTarget, rescheduleDate, rescheduleBarberId]);

  async function handleSetStatus(bookingId: string, status: BookingStatus) {
    setBusyId(bookingId);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set_status", status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось изменить статус");
        return;
      }
      setNotice(`Статус обновлён: ${STATUS_META[status].label}`);
      await loadBookings();
    } catch {
      setError("Ошибка сети при обновлении статуса");
    } finally {
      setBusyId(null);
    }
  }

  function openCreateModal() {
    setCreateServiceId(services.find((s) => s.isActive)?.id ?? "");
    setCreateBarberId("");
    setCreateDate(today);
    setCreateTime("");
    setCreateClientName("");
    setCreateClientPhone("");
    setCreateComment("");
    setCreateError(null);
    setCreateOpen(true);
  }

  async function handleCreateSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!createTime) {
      setCreateError("Выберите свободное время");
      return;
    }
    setCreateSubmitting(true);
    setCreateError(null);
    try {
      const res = await fetch("/api/admin/bookings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          serviceId: createServiceId,
          barberId: createBarberId || undefined,
          date: createDate,
          time: createTime,
          clientName: createClientName,
          clientPhone: createClientPhone,
          clientComment: createComment || undefined,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setCreateError(data?.error ?? "Слот уже занят");
        if (Array.isArray(data?.slots)) {
          setCreateSlots(data.slots);
        }
        setCreateTime("");
        return;
      }
      if (!res.ok) {
        setCreateError(data?.error ?? "Не удалось создать запись");
        return;
      }
      setCreateOpen(false);
      setNotice(`Запись ${data?.booking?.publicToken ?? ""} создана`);
      await loadBookings();
    } catch {
      setCreateError("Ошибка сети при создании записи");
    } finally {
      setCreateSubmitting(false);
    }
  }

  function openRescheduleModal(booking: BookingRow) {
    const dt = formatTashkentDateTime(booking.startsAt);
    setRescheduleTarget(booking);
    setRescheduleDate(dt.dateIso);
    setRescheduleBarberId(booking.barber.id);
    setRescheduleTime("");
    setRescheduleError(null);
  }

  async function handleRescheduleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!rescheduleTarget) return;
    if (!rescheduleTime) {
      setRescheduleError("Выберите новое время");
      return;
    }
    setRescheduleSubmitting(true);
    setRescheduleError(null);
    try {
      const res = await fetch(`/api/admin/bookings/${rescheduleTarget.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "reschedule",
          date: rescheduleDate,
          time: rescheduleTime,
          barberId: rescheduleBarberId,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setRescheduleError(data?.error ?? "Выбранное время занято");
        if (Array.isArray(data?.slots)) {
          setRescheduleSlots(data.slots);
        }
        setRescheduleTime("");
        return;
      }
      if (!res.ok) {
        setRescheduleError(data?.error ?? "Не удалось перенести запись");
        return;
      }
      setRescheduleTarget(null);
      setNotice("Запись успешно перенесена");
      await loadBookings();
    } catch {
      setRescheduleError("Ошибка сети при переносе записи");
    } finally {
      setRescheduleSubmitting(false);
    }
  }

  const activeBarbersForCalendar = useMemo(() => {
    const base = barbers.filter((b) => b.isActive);
    return barberFilter ? base.filter((b) => b.id === barberFilter) : base;
  }, [barbers, barberFilter]);

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            02 / УПРАВЛЕНИЕ ЗАПИСЯМИ
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Журнал записей
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Создание вручную, перенос с проверкой слотов, завершение и отметка неявок.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex border border-white/[0.11] bg-[#111114]">
            <button
              type="button"
              onClick={() => setViewMode("table")}
              className={cn(
                "px-3 py-2 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] cursor-pointer",
                viewMode === "table"
                  ? "bg-[#C9A96E]/15 text-[#C9A96E]"
                  : "text-[#9A968E] hover:text-[#F3EFE6]"
              )}
            >
              <Table2 className="w-3.5 h-3.5" />
              <span>Таблица</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode("calendar")}
              className={cn(
                "px-3 py-2 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-[0.16em] cursor-pointer",
                viewMode === "calendar"
                  ? "bg-[#C9A96E]/15 text-[#C9A96E]"
                  : "text-[#9A968E] hover:text-[#F3EFE6]"
              )}
            >
              <Calendar className="w-3.5 h-3.5" />
              <span>Календарь дня</span>
            </button>
          </div>

          <button
            type="button"
            onClick={openCreateModal}
            className="px-4 py-2 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] font-medium cursor-pointer transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Новая запись</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#111114] border border-white/[0.11] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
        {viewMode === "calendar" ? (
          <label className="space-y-1 sm:col-span-2">
            <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
              Дата календаря
            </span>
            <input
              type="date"
              value={calendarDate}
              onChange={(e) => setCalendarDate(e.target.value)}
              className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
            />
          </label>
        ) : (
          <>
            <label className="space-y-1">
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                С даты
              </span>
              <input
                type="date"
                value={from}
                onChange={(e) => setFrom(e.target.value)}
                className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
            <label className="space-y-1">
              <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                По дату
              </span>
              <input
                type="date"
                value={to}
                onChange={(e) => setTo(e.target.value)}
                className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>
          </>
        )}

        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
            Мастер
          </span>
          <select
            value={barberFilter}
            onChange={(e) => setBarberFilter(e.target.value)}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
          >
            <option value="">Все</option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
            Статус
          </span>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
          >
            <option value="">Все</option>
            {(Object.keys(STATUS_META) as BookingStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
            Источник
          </span>
          <select
            value={sourceFilter}
            onChange={(e) => setSourceFilter(e.target.value)}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
          >
            <option value="">Все</option>
            <option value="WEB">Сайт</option>
            <option value="TELEGRAM">Telegram</option>
            <option value="ADMIN">Админ</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
            Поиск
          </span>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#9A968E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Имя, тел., код"
              className="w-full h-10 pl-8 pr-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] placeholder:text-[#9A968E]/60 focus:border-[#C9A96E] focus:outline-none"
            />
          </div>
        </label>
      </div>

      {notice ? (
        <div className="border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-sm text-emerald-200 flex items-center justify-between">
          <span>{notice}</span>
          <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {error ? (
        <div className="border border-red-500/40 bg-red-500/10 px-4 py-2.5 text-sm text-red-200 flex items-center justify-between">
          <span>{error}</span>
          <button type="button" onClick={() => setError(null)} className="cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>
      ) : null}

      {/* Content */}
      {loading ? (
        <div className="h-64 bg-[#111114] border border-white/[0.08] flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase tracking-[0.18em]">
          <RefreshCw className="w-4 h-4 animate-spin mr-2" />
          Загрузка записей...
        </div>
      ) : viewMode === "table" ? (
        <div className="bg-[#111114] border border-white/[0.11] overflow-x-auto">
          <table className="w-full text-sm min-w-[920px]">
            <thead>
              <tr className="border-b border-white/[0.11] font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E] text-left">
                <th className="py-3 px-4">Дата и время</th>
                <th className="py-3 px-3">Клиент</th>
                <th className="py-3 px-3">Услуга</th>
                <th className="py-3 px-3">Мастер</th>
                <th className="py-3 px-3">Источник</th>
                <th className="py-3 px-3">Статус</th>
                <th className="py-3 px-4 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {bookings.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-sm text-[#9A968E]"
                  >
                    Записей по выбранным фильтрам не найдено.
                  </td>
                </tr>
              ) : (
                bookings.map((b) => {
                  const dt = formatTashkentDateTime(b.startsAt);
                  const meta = STATUS_META[b.status];
                  const isBusy = busyId === b.id;
                  return (
                    <tr key={b.id} className="hover:bg-white/[0.02] align-top">
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-mono text-sm text-[#F3EFE6]">
                          {dt.time}
                        </div>
                        <div className="font-mono text-[10px] text-[#9A968E]">
                          {dt.dateLabel} · {b.publicToken}
                        </div>
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="text-[#F3EFE6] font-medium">
                          {b.client.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#9A968E]">
                          {b.client.phone}
                        </div>
                        {b.clientComment ? (
                          <div className="text-xs text-[#9A968E]/80 mt-1 italic max-w-[220px]">
                            «{b.clientComment}»
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-3">
                        <div className="text-[#F3EFE6]">{b.service.name}</div>
                        <div className="font-mono text-[11px] text-[#9A968E]">
                          {formatPrice(b.priceUzs)} · {formatDuration(b.durationMin)}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-[#F3EFE6]">
                        {b.barber.name}
                      </td>
                      <td className="py-3.5 px-3 font-mono text-[10px] uppercase tracking-[0.14em] text-[#9A968E]">
                        {SOURCE_LABELS[b.source]}
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={cn(
                            "inline-block border px-2 py-0.5 font-mono text-[10px] uppercase tracking-[0.12em]",
                            meta.cls
                          )}
                        >
                          {meta.label}
                        </span>
                        {b.paymentStatus === "PAID" ? (
                          <div className="mt-1 font-mono text-[9px] uppercase text-emerald-300">
                            ✓ Оплачено {b.paymentProvider === "PAYCOM" ? "Payme" : ""}
                          </div>
                        ) : b.paymentStatus === "PENDING" ? (
                          <div className="mt-1 font-mono text-[9px] uppercase text-amber-200">
                            ⏳ Ожидает оплату
                          </div>
                        ) : b.paymentStatus === "REFUNDED" ? (
                          <div className="mt-1 font-mono text-[9px] uppercase text-[#9A968E]">
                            ↩ Возврат
                          </div>
                        ) : b.paymentStatus === "FAILED" ? (
                          <div className="mt-1 font-mono text-[9px] uppercase text-red-300">
                            Оплата не прошла
                          </div>
                        ) : null}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex items-center justify-end gap-1.5 flex-wrap">
                          {b.status !== "COMPLETED" && b.status !== "CANCELLED" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetStatus(b.id, "COMPLETED")}
                              title="Отметить выполненной"
                              className="p-1.5 border border-emerald-500/35 text-emerald-300 hover:bg-emerald-500/15 cursor-pointer disabled:opacity-40"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                          {b.status !== "COMPLETED" && b.status !== "CANCELLED" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openRescheduleModal(b)}
                              title="Перенести"
                              className="px-2 py-1 border border-[#C9A96E]/40 text-[#C9A96E] hover:bg-[#C9A96E]/15 font-mono text-[10px] uppercase cursor-pointer disabled:opacity-40"
                            >
                              <Clock className="w-3.5 h-3.5 inline mr-1" />
                              Перенос
                            </button>
                          ) : null}
                          {b.status !== "NO_SHOW" && b.status !== "COMPLETED" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetStatus(b.id, "NO_SHOW")}
                              title="Неявка"
                              className="p-1.5 border border-red-500/35 text-red-300 hover:bg-red-500/15 cursor-pointer disabled:opacity-40"
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                          {b.status !== "CANCELLED" && b.status !== "COMPLETED" ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetStatus(b.id, "CANCELLED")}
                              title="Отменить"
                              className="p-1.5 border border-white/15 text-[#9A968E] hover:text-red-200 hover:border-red-500/40 cursor-pointer disabled:opacity-40"
                            >
                              <XCircle className="w-3.5 h-3.5" />
                            </button>
                          ) : null}
                          {(b.status === "CANCELLED" || b.status === "NO_SHOW") ? (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSetStatus(b.id, "CONFIRMED")}
                              className="px-2 py-1 border border-white/15 text-[#F3EFE6] hover:border-[#C9A96E] font-mono text-[10px] uppercase cursor-pointer disabled:opacity-40"
                            >
                              Вернуть
                            </button>
                          ) : null}
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        /* Calendar Day View */
        <div className="bg-[#111114] border border-white/[0.11] overflow-x-auto">
          <div className="min-w-[780px]">
            <div
              className="grid border-b border-white/[0.11]"
              style={{
                gridTemplateColumns: `72px repeat(${Math.max(1, activeBarbersForCalendar.length)}, minmax(150px, 1fr))`,
              }}
            >
              <div className="p-3 font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E] border-r border-white/[0.08]">
                Время
              </div>
              {activeBarbersForCalendar.map((b) => (
                <div
                  key={b.id}
                  className="p-3 border-r border-white/[0.08] last:border-r-0"
                >
                  <div className="text-sm font-medium text-[#F3EFE6] truncate">
                    {b.name}
                  </div>
                  <div className="font-mono text-[10px] text-[#9A968E] truncate">
                    {b.grade}
                  </div>
                </div>
              ))}
            </div>

            {CALENDAR_HOURS.map((hour) => (
              <div
                key={hour}
                className="grid border-b border-white/[0.06] last:border-b-0 min-h-[68px]"
                style={{
                  gridTemplateColumns: `72px repeat(${Math.max(1, activeBarbersForCalendar.length)}, minmax(150px, 1fr))`,
                }}
              >
                <div className="p-2.5 font-mono text-[11px] text-[#9A968E] border-r border-white/[0.08]">
                  {String(hour).padStart(2, "0")}:00
                </div>
                {activeBarbersForCalendar.map((barber) => {
                  const slotBookings = bookings.filter((bk) => {
                    const dt = formatTashkentDateTime(bk.startsAt);
                    return bk.barber.id === barber.id && dt.hour === hour;
                  });
                  return (
                    <div
                      key={`${barber.id}-${hour}`}
                      className="p-1.5 border-r border-white/[0.08] last:border-r-0 space-y-1.5"
                    >
                      {slotBookings.map((bk) => {
                        const dt = formatTashkentDateTime(bk.startsAt);
                        return (
                          <button
                            key={bk.id}
                            type="button"
                            onClick={() => openRescheduleModal(bk)}
                            className={cn(
                              "w-full text-left p-2 border transition-colors cursor-pointer",
                              STATUS_META[bk.status].cls
                            )}
                          >
                            <div className="font-mono text-[10px]">
                              {dt.time} · {bk.client.name}
                            </div>
                            <div className="text-[11px] opacity-90 truncate">
                              {bk.service.name}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Create Booking Modal */}
      {createOpen ? (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg max-h-[90vh] overflow-y-auto bg-[#111114] border border-white/[0.14] p-6">
            <div className="flex items-center justify-between mb-5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  РУЧНАЯ ЗАПИСЬ
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6]">
                  Создать запись
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleCreateSubmit} className="space-y-4">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Услуга
                </span>
                <select
                  required
                  value={createServiceId}
                  onChange={(e) => setCreateServiceId(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                >
                  {services
                    .filter((s) => s.isActive)
                    .map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} — {formatPrice(s.priceUzs)} ({formatDuration(s.durationMin)})
                      </option>
                    ))}
                </select>
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                    Мастер
                  </span>
                  <select
                    value={createBarberId}
                    onChange={(e) => setCreateBarberId(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  >
                    <option value="">Любой свободный</option>
                    {barbers
                      .filter((b) => b.isActive)
                      .map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                    Дата
                  </span>
                  <input
                    type="date"
                    required
                    value={createDate}
                    onChange={(e) => setCreateDate(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Свободное время
                </div>
                {createSlotsLoading ? (
                  <div className="text-xs text-[#9A968E]">Загрузка слотов...</div>
                ) : createSlots.filter((s) => s.available).length === 0 ? (
                  <div className="text-xs text-[#9A968E]">
                    Нет свободных слотов на выбранную дату.
                  </div>
                ) : (
                  <div className="grid grid-cols-4 sm:grid-cols-5 gap-1.5 max-h-36 overflow-y-auto">
                    {createSlots
                      .filter((s) => s.available)
                      .map((s) => (
                        <button
                          key={s.time}
                          type="button"
                          onClick={() => setCreateTime(s.time)}
                          className={cn(
                            "h-8 font-mono text-xs border transition-colors cursor-pointer",
                            createTime === s.time
                              ? "border-[#C9A96E] bg-[#C9A96E] text-[#09090B] font-medium"
                              : "border-white/[0.12] bg-[#18181C] text-[#F3EFE6] hover:border-[#C9A96E]/60"
                          )}
                        >
                          {s.time}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                    Имя клиента
                  </span>
                  <input
                    type="text"
                    required
                    value={createClientName}
                    onChange={(e) => setCreateClientName(e.target.value)}
                    placeholder="Тимур К."
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                    Телефон
                  </span>
                  <input
                    type="tel"
                    required
                    value={createClientPhone}
                    onChange={(e) => setCreateClientPhone(formatPhoneInput(e.target.value))}
                    placeholder="+998 (90) 123-45-67"
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Комментарий (опционально)
                </span>
                <textarea
                  rows={2}
                  value={createComment}
                  onChange={(e) => setCreateComment(e.target.value)}
                  className="w-full p-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                />
              </label>

              {createError ? (
                <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                  {createError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="px-4 py-2 border border-white/[0.15] text-xs font-mono uppercase tracking-[0.16em] text-[#9A968E] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={createSubmitting}
                  className="px-5 py-2 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] text-xs font-mono uppercase tracking-[0.16em] font-medium cursor-pointer disabled:opacity-50"
                >
                  {createSubmitting ? "Сохранение..." : "Создать"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {/* Reschedule Modal */}
      {rescheduleTarget ? (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#111114] border border-white/[0.14] p-6">
            <div className="flex items-center justify-between mb-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  ПЕРЕНОС · {rescheduleTarget.publicToken}
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6]">
                  {rescheduleTarget.client.name}
                </h2>
                <p className="text-xs text-[#9A968E]">
                  {rescheduleTarget.service.name}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setRescheduleTarget(null)}
                className="text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleRescheduleSubmit} className="space-y-4">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Мастер
                </span>
                <select
                  value={rescheduleBarberId}
                  onChange={(e) => setRescheduleBarberId(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                >
                  {barbers
                    .filter((b) => b.isActive)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                </select>
              </label>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Новая дата
                </span>
                <input
                  type="date"
                  required
                  value={rescheduleDate}
                  onChange={(e) => setRescheduleDate(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                />
              </label>

              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Новое время
                </div>
                {rescheduleSlotsLoading ? (
                  <div className="text-xs text-[#9A968E]">Загрузка слотов...</div>
                ) : rescheduleSlots.filter((s) => s.available).length === 0 ? (
                  <div className="text-xs text-[#9A968E]">
                    Нет свободных слотов на эту дату.
                  </div>
                ) : (
                  <div className="grid grid-cols-4 gap-1.5 max-h-40 overflow-y-auto">
                    {rescheduleSlots
                      .filter((s) => s.available)
                      .map((s) => (
                        <button
                          key={s.time}
                          type="button"
                          onClick={() => setRescheduleTime(s.time)}
                          className={cn(
                            "h-8 font-mono text-xs border transition-colors cursor-pointer",
                            rescheduleTime === s.time
                              ? "border-[#C9A96E] bg-[#C9A96E] text-[#09090B] font-medium"
                              : "border-white/[0.12] bg-[#18181C] text-[#F3EFE6] hover:border-[#C9A96E]/60"
                          )}
                        >
                          {s.time}
                        </button>
                      ))}
                  </div>
                )}
              </div>

              {rescheduleError ? (
                <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                  {rescheduleError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRescheduleTarget(null)}
                  className="px-4 py-2 border border-white/[0.15] text-xs font-mono uppercase tracking-[0.16em] text-[#9A968E] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={rescheduleSubmitting}
                  className="px-5 py-2 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] text-xs font-mono uppercase tracking-[0.16em] font-medium cursor-pointer disabled:opacity-50"
                >
                  {rescheduleSubmitting ? "Перенос..." : "Сохранить"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
