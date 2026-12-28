"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  FileText,
  RefreshCw,
  Save,
  Search,
  UserX,
  X,
} from "lucide-react";
import { cn, formatDuration, formatPrice } from "@/lib/utils";

type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

interface BarberBooking {
  id: string;
  publicToken: string;
  status: BookingStatus;
  source: "WEB" | "TELEGRAM" | "ADMIN";
  startsAt: string;
  endsAt: string;
  priceUzs: number;
  durationMin: number;
  clientComment: string | null;
  paymentStatus?: "UNPAID" | "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  paymentProvider?: string | null;
  service: { id: string; name: string; durationMin: number; priceUzs: number };
  client: {
    id: string;
    name: string;
    phone: string;
    telegramUsername: string | null;
    privateNote: string | null;
  };
}

interface ClientDetail {
  client: { id: string; name: string; phone: string; telegramUsername: string | null };
  note: string;
  noteUpdatedAt: string | null;
  bookings: Array<{
    id: string;
    publicToken: string;
    startsAt: string;
    status: BookingStatus;
    priceUzs: number;
    durationMin: number;
    clientComment: string | null;
    service: { name: string };
  }>;
}

const STATUS_META: Record<BookingStatus, { label: string; cls: string }> = {
  PENDING: { label: "Ожидает", cls: "border-amber-500/40 bg-amber-500/10 text-amber-200" },
  CONFIRMED: { label: "Подтверждена", cls: "border-[#C9A96E]/50 bg-[#C9A96E]/12 text-[#E0C794]" },
  COMPLETED: { label: "Завершена", cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" },
  CANCELLED: { label: "Отменена", cls: "border-white/15 bg-white/[0.04] text-[#9A968E]" },
  NO_SHOW: { label: "Неявка", cls: "border-red-500/40 bg-red-500/10 text-red-200" },
};

const DAY_NAMES = ["Вс", "Пн", "Вт", "Ср", "Чт", "Пт", "Сб"];
const CALENDAR_HOURS = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21];

function getTodayIso(): string {
  const shifted = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function shiftIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function toTashkentParts(iso: string): { dateIso: string; dateLabel: string; time: string; hour: number } {
  const shifted = new Date(new Date(iso).getTime() + 5 * 60 * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return {
    dateIso: `${y}-${m}-${d}`,
    dateLabel: `${d}.${m}`,
    time: `${String(shifted.getUTCHours()).padStart(2, "0")}:${String(shifted.getUTCMinutes()).padStart(2, "0")}`,
    hour: shifted.getUTCHours(),
  };
}

function getWeekDates(anchorIso: string): Array<{ iso: string; dayShort: string; dayNum: string }> {
  const [y, m, d] = anchorIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, d || 1));
  const dow = dt.getUTCDay();
  const mondayOffset = dow === 0 ? -6 : 1 - dow;
  return Array.from({ length: 7 }, (_, i) => {
    const cur = new Date(dt.getTime() + (mondayOffset + i) * 86_400_000);
    const iso = `${cur.getUTCFullYear()}-${String(cur.getUTCMonth() + 1).padStart(2, "0")}-${String(cur.getUTCDate()).padStart(2, "0")}`;
    return {
      iso,
      dayShort: DAY_NAMES[cur.getUTCDay()],
      dayNum: String(cur.getUTCDate()).padStart(2, "0"),
    };
  });
}

export function BarberBookingsView() {
  const today = getTodayIso();
  const [mode, setMode] = useState<"today" | "week" | "calendar">("today");
  const [anchorDate, setAnchorDate] = useState(today);
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");

  const [bookings, setBookings] = useState<BarberBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Client drawer
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerLoading, setDrawerLoading] = useState(false);
  const [drawerClient, setDrawerClient] = useState<ClientDetail | null>(null);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const weekDates = useMemo(() => getWeekDates(anchorDate), [anchorDate]);
  const from = mode === "today" ? anchorDate : weekDates[0].iso;
  const to = mode === "today" ? anchorDate : weekDates[6].iso;

  const loadBookings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ from, to });
      if (statusFilter) qs.set("status", statusFilter);
      if (search.trim()) qs.set("q", search.trim());
      const res = await fetch(`/api/barber/bookings?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить записи");
        return;
      }
      setBookings(data.bookings ?? []);
    } catch {
      setError("Ошибка сети при загрузке записей");
    } finally {
      setLoading(false);
    }
  }, [from, to, statusFilter, search]);

  useEffect(() => {
    loadBookings();
  }, [loadBookings]);

  async function updateStatus(bookingId: string, status: "COMPLETED" | "NO_SHOW") {
    setBusyId(bookingId);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/barber/bookings/${bookingId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось обновить статус");
        return;
      }
      setNotice(`Статус обновлён: ${STATUS_META[status].label}`);
      await loadBookings();
    } finally {
      setBusyId(null);
    }
  }

  async function openClientDrawer(clientId: string) {
    setDrawerOpen(true);
    setDrawerLoading(true);
    setDrawerClient(null);
    try {
      const res = await fetch(`/api/barber/clients/${clientId}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (res.ok) {
        setDrawerClient(data);
        setNoteDraft(data.note ?? "");
      }
    } finally {
      setDrawerLoading(false);
    }
  }

  async function saveClientNote() {
    if (!drawerClient) return;
    setSavingNote(true);
    try {
      const res = await fetch(`/api/barber/clients/${drawerClient.client.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteDraft }),
      });
      if (res.ok) {
        const data = await res.json();
        setDrawerClient((prev) =>
          prev ? { ...prev, note: data.note, noteUpdatedAt: data.noteUpdatedAt } : prev
        );
        setNotice("Заметка о клиенте сохранена");
        await loadBookings();
      }
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            01 / РАБОЧЕЕ РАСПИСАНИЕ
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Мои записи
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Просмотр смен, отметка выполненных визитов, неявок и быстрые заметки о клиентах.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "today", label: "Сегодня" },
              { id: "week", label: "Неделя" },
              { id: "calendar", label: "Календарь" },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setMode(tab.id)}
              className={cn(
                "px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.16em] border cursor-pointer",
                mode === tab.id
                  ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                  : "border-white/[0.11] text-[#9A968E] hover:text-[#F3EFE6]"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Controls */}
      <div className="bg-[#111114] border border-white/[0.11] p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setAnchorDate(shiftIso(anchorDate, mode === "today" ? -1 : -7))}
            className="w-9 h-9 border border-white/[0.12] flex items-center justify-center text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <input
            type="date"
            value={anchorDate}
            onChange={(e) => setAnchorDate(e.target.value)}
            className="h-9 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
          />
          <button
            type="button"
            onClick={() => setAnchorDate(shiftIso(anchorDate, mode === "today" ? 1 : 7))}
            className="w-9 h-9 border border-white/[0.12] flex items-center justify-center text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setAnchorDate(today)}
            className="px-3 h-9 border border-white/[0.12] font-mono text-[10px] uppercase text-[#C9A96E] hover:border-[#C9A96E] cursor-pointer"
          >
            К сегодня
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="h-9 px-3 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6]"
          >
            <option value="">Все статусы</option>
            {(Object.keys(STATUS_META) as BookingStatus[]).map((s) => (
              <option key={s} value={s}>
                {STATUS_META[s].label}
              </option>
            ))}
          </select>

          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#9A968E] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Клиент или телефон"
              className="h-9 pl-8 pr-3 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6] w-48"
            />
          </div>
        </div>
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

      {loading ? (
        <div className="h-56 bg-[#111114] border border-white/[0.08] flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase">
          <RefreshCw className="w-4 h-4 animate-spin mr-2" />
          Загрузка расписания...
        </div>
      ) : mode === "calendar" ? (
        <div className="bg-[#111114] border border-white/[0.11] overflow-x-auto">
          <div className="min-w-[820px]">
            <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-white/[0.11]">
              <div className="p-2.5 font-mono text-[10px] text-[#9A968E] border-r border-white/[0.08]">
                Час
              </div>
              {weekDates.map((wd) => (
                <div
                  key={wd.iso}
                  className={cn(
                    "p-2.5 text-center border-r border-white/[0.08] last:border-r-0",
                    wd.iso === today && "bg-[#C9A96E]/10"
                  )}
                >
                  <div className="font-mono text-[10px] uppercase text-[#9A968E]">
                    {wd.dayShort}
                  </div>
                  <div className="font-mono text-sm text-[#F3EFE6]">
                    {wd.dayNum}
                  </div>
                </div>
              ))}
            </div>

            {CALENDAR_HOURS.map((hour) => (
              <div
                key={hour}
                className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] border-b border-white/[0.06] last:border-b-0 min-h-[60px]"
              >
                <div className="p-2 font-mono text-[10px] text-[#9A968E] border-r border-white/[0.08]">
                  {String(hour).padStart(2, "0")}:00
                </div>
                {weekDates.map((wd) => {
                  const items = bookings.filter((b) => {
                    const p = toTashkentParts(b.startsAt);
                    return p.dateIso === wd.iso && p.hour === hour;
                  });
                  return (
                    <div
                      key={`${wd.iso}-${hour}`}
                      className="p-1 border-r border-white/[0.08] last:border-r-0 space-y-1"
                    >
                      {items.map((bk) => {
                        const p = toTashkentParts(bk.startsAt);
                        return (
                          <button
                            key={bk.id}
                            type="button"
                            onClick={() => openClientDrawer(bk.client.id)}
                            className={cn(
                              "w-full text-left p-1.5 border text-[10px] cursor-pointer",
                              STATUS_META[bk.status].cls
                            )}
                          >
                            <div className="font-mono font-medium">
                              {p.time} · {bk.client.name}
                            </div>
                            <div className="truncate opacity-85">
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
      ) : bookings.length === 0 ? (
        <div className="bg-[#111114] border border-white/[0.11] py-14 text-center text-sm text-[#9A968E]">
          На выбранный период записей нет.
        </div>
      ) : (
        <div className="space-y-3">
          {bookings.map((b) => {
            const p = toTashkentParts(b.startsAt);
            const meta = STATUS_META[b.status];
            const isBusy = busyId === b.id;
            return (
              <div
                key={b.id}
                className="bg-[#111114] border border-white/[0.11] p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4"
              >
                <div className="flex items-start gap-4 min-w-0">
                  <div className="shrink-0 w-18 text-center border border-[#C9A96E]/35 bg-[#C9A96E]/5 py-2 px-2">
                    <div className="font-mono text-base text-[#F3EFE6]">{p.time}</div>
                    <div className="font-mono text-[10px] text-[#C9A96E]">
                      {p.dateLabel}
                    </div>
                  </div>

                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-base font-medium text-[#F3EFE6]">
                        {b.client.name}
                      </span>
                      <span
                        className={cn(
                          "px-2 py-0.5 border font-mono text-[9px] uppercase tracking-[0.12em]",
                          meta.cls
                        )}
                      >
                        {meta.label}
                      </span>
                      {b.paymentStatus === "PAID" ? (
                        <span className="px-2 py-0.5 border border-emerald-500/40 bg-emerald-500/10 text-emerald-200 font-mono text-[9px] uppercase">
                          Оплачено Payme
                        </span>
                      ) : b.paymentStatus === "PENDING" ? (
                        <span className="px-2 py-0.5 border border-amber-500/40 bg-amber-500/10 text-amber-200 font-mono text-[9px] uppercase">
                          Ожидает оплату
                        </span>
                      ) : null}
                    </div>
                    <div className="text-sm text-[#F3EFE6]/85">
                      {b.service.name} ·{" "}
                      <span className="font-mono text-xs text-[#C9A96E]">
                        {formatPrice(b.priceUzs)}
                      </span>{" "}
                      ·{" "}
                      <span className="font-mono text-xs text-[#9A968E]">
                        {formatDuration(b.durationMin)}
                      </span>
                    </div>
                    <div className="font-mono text-[11px] text-[#9A968E]">
                      {b.client.phone} · {b.publicToken}
                    </div>
                    {b.clientComment ? (
                      <div className="text-xs text-[#9A968E] italic">
                        Комментарий: «{b.clientComment}»
                      </div>
                    ) : null}
                    {b.client.privateNote ? (
                      <div className="inline-flex items-center gap-1.5 text-xs text-[#C9A96E]/90 bg-[#C9A96E]/10 px-2.5 py-1 border border-[#C9A96E]/25 mt-1">
                        <FileText className="w-3 h-3 shrink-0" />
                        <span className="truncate max-w-md">{b.client.privateNote}</span>
                      </div>
                    ) : null}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openClientDrawer(b.client.id)}
                    className="px-3 py-2 border border-white/[0.14] text-xs font-mono uppercase tracking-[0.12em] text-[#F3EFE6] hover:border-[#C9A96E] cursor-pointer"
                  >
                    Карточка клиента
                  </button>
                  {b.status !== "COMPLETED" && b.status !== "CANCELLED" ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateStatus(b.id, "COMPLETED")}
                      className="px-3 py-2 border border-emerald-500/45 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20 inline-flex items-center gap-1.5 text-xs font-mono uppercase cursor-pointer disabled:opacity-40"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Выполнена</span>
                    </button>
                  ) : null}
                  {b.status !== "NO_SHOW" &&
                  b.status !== "COMPLETED" &&
                  b.status !== "CANCELLED" ? (
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => updateStatus(b.id, "NO_SHOW")}
                      className="px-3 py-2 border border-red-500/40 bg-red-500/10 text-red-200 hover:bg-red-500/20 inline-flex items-center gap-1.5 text-xs font-mono uppercase cursor-pointer disabled:opacity-40"
                    >
                      <UserX className="w-3.5 h-3.5" />
                      <span>Неявка</span>
                    </button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Client Drawer */}
      {drawerOpen ? (
        <div className="fixed inset-0 z-50 bg-black/70 flex justify-end">
          <button
            type="button"
            className="flex-1"
            onClick={() => setDrawerOpen(false)}
            aria-label="Закрыть карточку"
          />
          <div className="w-full max-w-md bg-[#111114] border-l border-white/[0.14] h-full overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between border-b border-white/[0.08] pb-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  КАРТОЧКА КЛИЕНТА
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5">
                  {drawerClient?.client.name ?? "Загрузка..."}
                </h2>
                {drawerClient ? (
                  <div className="font-mono text-xs text-[#9A968E]">
                    {drawerClient.client.phone}
                  </div>
                ) : null}
              </div>
              <button
                type="button"
                onClick={() => setDrawerOpen(false)}
                className="text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {drawerLoading ? (
              <div className="text-xs font-mono uppercase text-[#9A968E]">
                Загрузка истории...
              </div>
            ) : drawerClient ? (
              <>
                <div className="space-y-2">
                  <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                    Приватная заметка мастера
                  </label>
                  <textarea
                    rows={4}
                    value={noteDraft}
                    onChange={(e) => setNoteDraft(e.target.value)}
                    placeholder="Насадка, пробор, особенности роста волос, напиток..."
                    className="w-full p-3 bg-[#18181C] border border-white/[0.12] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={saveClientNote}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] font-mono text-[10px] uppercase font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingNote ? "Сохранение..." : "Сохранить заметку"}</span>
                  </button>
                </div>

                <div className="space-y-2.5 border-t border-white/[0.08] pt-4">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                    История визитов ({drawerClient.bookings.length})
                  </div>
                  <div className="space-y-2">
                    {drawerClient.bookings.map((vb) => {
                      const p = toTashkentParts(vb.startsAt);
                      return (
                        <div
                          key={vb.id}
                          className="p-3 bg-[#18181C] border border-white/[0.08] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-mono text-xs text-[#F3EFE6]">
                              {p.dateLabel} · {p.time}
                            </span>
                            <span
                              className={cn(
                                "px-1.5 py-0.5 border font-mono text-[9px] uppercase",
                                STATUS_META[vb.status].cls
                              )}
                            >
                              {STATUS_META[vb.status].label}
                            </span>
                          </div>
                          <div className="text-sm text-[#F3EFE6]/90">
                            {vb.service.name}
                          </div>
                          <div className="font-mono text-[11px] text-[#C9A96E]">
                            {formatPrice(vb.priceUzs)}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : null}
          </div>
        </div>
      ) : null}
    </div>
  );
}
