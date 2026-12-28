"use client";

import { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  RefreshCw,
  Repeat,
  Star,
  TrendingUp,
  UserX,
  XCircle,
} from "lucide-react";
import type { AdminAnalyticsResult } from "@/lib/analytics";
import { cn, formatPrice } from "@/lib/utils";

interface BarberOption {
  id: string;
  name: string;
  grade: string;
  isActive: boolean;
}

const CATEGORY_LABELS: Record<string, string> = {
  HAIRCUTS: "Стрижки",
  BEARD: "Борода и бритьё",
  COMBOS: "Комплексы",
  CARE: "Уход",
};

function getTodayIso(): string {
  const shifted = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const y = shifted.getUTCFullYear();
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function shiftIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

function monthStartIso(todayIso: string): string {
  return `${todayIso.slice(0, 7)}-01`;
}

function heatColor(count: number, maxCount: number): string {
  if (count <= 0 || maxCount <= 0) return "rgba(243, 239, 230, 0.04)";
  const ratio = count / maxCount;
  if (ratio < 0.25) return "rgba(201, 169, 110, 0.22)";
  if (ratio < 0.5) return "rgba(201, 169, 110, 0.44)";
  if (ratio < 0.75) return "rgba(201, 169, 110, 0.68)";
  return "rgba(201, 169, 110, 0.94)";
}

export function AnalyticsDashboard() {
  const today = getTodayIso();
  const [preset, setPreset] = useState<"today" | "7d" | "30d" | "month" | "custom">("30d");
  const [from, setFrom] = useState(() => shiftIso(today, -29));
  const [to, setTo] = useState(() => today);
  const [barberId, setBarberId] = useState("");

  const [analytics, setAnalytics] = useState<AdminAnalyticsResult | null>(null);
  const [barbers, setBarbers] = useState<BarberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAnalytics = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ from, to });
      if (barberId) qs.set("barberId", barberId);
      const res = await fetch(`/api/admin/analytics?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить аналитику");
        return;
      }
      setAnalytics(data.analytics);
      setBarbers(data.barbers ?? []);
    } catch {
      setError("Ошибка сети при загрузке аналитики");
    } finally {
      setLoading(false);
    }
  }, [from, to, barberId]);

  useEffect(() => {
    loadAnalytics();
  }, [loadAnalytics]);

  function applyPreset(next: "today" | "7d" | "30d" | "month") {
    const t = getTodayIso();
    setPreset(next);
    if (next === "today") {
      setFrom(t);
      setTo(t);
    } else if (next === "7d") {
      setFrom(shiftIso(t, -6));
      setTo(t);
    } else if (next === "30d") {
      setFrom(shiftIso(t, -29));
      setTo(t);
    } else {
      setFrom(monthStartIso(t));
      setTo(t);
    }
  }

  const maxDailyRevenue =
    analytics?.dailySeries.reduce(
      (max, p) => Math.max(max, p.actualRevenueUzs + p.forecastRevenueUzs),
      0
    ) ?? 0;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-5 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            01 / АНАЛИТИКА И ОТЧЁТЫ
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Сводка клуба
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Выручка, загрузка мастеров, возвращаемость и тепловая карта спроса.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { id: "today", label: "Сегодня" },
              { id: "7d", label: "7 дней" },
              { id: "30d", label: "30 дней" },
              { id: "month", label: "Этот месяц" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => applyPreset(item.id)}
              className={cn(
                "px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] border transition-colors cursor-pointer",
                preset === item.id
                  ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                  : "border-white/[0.11] text-[#9A968E] hover:text-[#F3EFE6]"
              )}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={loadAnalytics}
            className="p-2 border border-white/[0.11] text-[#9A968E] hover:text-[#C9A96E] hover:border-[#C9A96E]/50 transition-colors cursor-pointer"
            title="Обновить"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-[#111114] border border-white/[0.11] p-4">
        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
            С даты
          </span>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setPreset("custom");
              setFrom(e.target.value);
            }}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
          />
        </label>
        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
            По дату
          </span>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setPreset("custom");
              setTo(e.target.value);
            }}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
          />
        </label>
        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
            Мастер
          </span>
          <select
            value={barberId}
            onChange={(e) => setBarberId(e.target.value)}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
          >
            <option value="">Все мастера</option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
      </div>

      {error ? (
        <div className="border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      {loading && !analytics ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div
              key={i}
              className="h-28 bg-[#111114] border border-white/[0.08] animate-pulse"
            />
          ))}
        </div>
      ) : analytics ? (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
                  Всего записей
                </span>
                <Calendar className="w-4 h-4 text-[#C9A96E]" strokeWidth={1.6} />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">
                {analytics.summary.totalBookings}
              </div>
              <div className="text-xs text-[#9A968E] mt-2">
                Завершено: {analytics.summary.completedCount} · В работе:{" "}
                {analytics.summary.confirmedCount + analytics.summary.pendingCount}
              </div>
            </div>

            <div className="bg-[#111114] border border-[#C9A96E]/35 p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  Фактическая выручка
                </span>
                <TrendingUp className="w-4 h-4 text-[#C9A96E]" strokeWidth={1.6} />
              </div>
              <div className="font-mono text-2xl sm:text-3xl text-[#F3EFE6]">
                {formatPrice(analytics.summary.actualRevenueUzs)}
              </div>
              <div className="text-xs text-[#9A968E] mt-2">
                Средний чек: {formatPrice(analytics.summary.averageCheckUzs)}
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
                  Прогноз выручки
                </span>
                <TrendingUp className="w-4 h-4 text-[#9A968E]" strokeWidth={1.6} />
              </div>
              <div className="font-mono text-2xl sm:text-3xl text-[#F3EFE6]">
                {formatPrice(analytics.summary.forecastRevenueUzs)}
              </div>
              <div className="text-xs text-[#9A968E] mt-2">
                Итого с фактом:{" "}
                {formatPrice(analytics.summary.totalProjectedRevenueUzs)}
              </div>
              <div className="font-mono text-[10px] text-emerald-300 mt-1">
                Оплачено Payme: {formatPrice(analytics.summary.paidRevenueUzs)} (
                {analytics.summary.paidCount})
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
                  Возвращаемость клиентов
                </span>
                <Repeat className="w-4 h-4 text-[#C9A96E]" strokeWidth={1.6} />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">
                {analytics.retention.retentionRatePct}%
              </div>
              <div className="text-xs text-[#9A968E] mt-2">
                Повторных: {analytics.retention.returningClients} из{" "}
                {analytics.retention.totalClients} клиентов
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
                  Отмены
                </span>
                <XCircle className="w-4 h-4 text-[#9A968E]" strokeWidth={1.6} />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">
                {analytics.summary.cancelledCount}
              </div>
              <div className="text-xs text-[#9A968E] mt-2">
                {analytics.summary.cancellationRatePct}% от всех записей периода
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
                  Неявки (NO SHOW)
                </span>
                <UserX className="w-4 h-4 text-[#9A968E]" strokeWidth={1.6} />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">
                {analytics.summary.noShowCount}
              </div>
              <div className="text-xs text-[#9A968E] mt-2">
                {analytics.summary.noShowRatePct}% от всех записей периода
              </div>
            </div>
          </div>

          {/* Daily chart */}
          <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  ДИНАМИКА ПО ДНЯМ
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5">
                  Выручка (факт и прогноз)
                </h2>
              </div>
              <div className="flex items-center gap-4 font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-[#C9A96E]" />
                  Факт
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 bg-[#C9A96E]/35 border border-[#C9A96E]/60" />
                  Прогноз
                </span>
              </div>
            </div>

            {analytics.dailySeries.length === 0 ? (
              <p className="text-sm text-[#9A968E]">Нет данных за выбранный период.</p>
            ) : (
              <div className="overflow-x-auto pb-2">
                <div className="flex items-end gap-1.5 h-48 min-w-[480px]">
                  {analytics.dailySeries.map((pt) => {
                    const total = pt.actualRevenueUzs + pt.forecastRevenueUzs;
                    const actualH =
                      maxDailyRevenue > 0
                        ? Math.round((pt.actualRevenueUzs / maxDailyRevenue) * 100)
                        : 0;
                    const forecastH =
                      maxDailyRevenue > 0
                        ? Math.round((pt.forecastRevenueUzs / maxDailyRevenue) * 100)
                        : 0;
                    return (
                      <div
                        key={pt.date}
                        className="flex-1 min-w-[14px] h-full flex flex-col justify-end items-center group relative"
                        title={`${pt.date}: факт ${formatPrice(pt.actualRevenueUzs)}, прогноз ${formatPrice(pt.forecastRevenueUzs)}, записей ${pt.totalBookings}`}
                      >
                        <div className="w-full flex flex-col justify-end h-[160px] bg-white/[0.02]">
                          {forecastH > 0 ? (
                            <div
                              className="w-full bg-[#C9A96E]/35 border-t border-[#C9A96E]/70 transition-all"
                              style={{ height: `${Math.max(forecastH, 3)}%` }}
                            />
                          ) : null}
                          {actualH > 0 ? (
                            <div
                              className="w-full bg-[#C9A96E] transition-all"
                              style={{ height: `${Math.max(actualH, 3)}%` }}
                            />
                          ) : null}
                          {total === 0 ? (
                            <div className="w-full h-[2px] bg-white/[0.08]" />
                          ) : null}
                        </div>
                        <span className="mt-2 font-mono text-[9px] text-[#9A968E] truncate max-w-full">
                          {analytics.dailySeries.length <= 15 ||
                          analytics.dailySeries.indexOf(pt) % 3 === 0
                            ? pt.label
                            : ""}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Utilization + Top services */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
            <div className="xl:col-span-6 bg-[#111114] border border-white/[0.11] p-5 sm:p-6">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                ЭФФЕКТИВНОСТЬ
              </div>
              <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5 mb-5">
                Загрузка мастеров
              </h2>

              <div className="space-y-4">
                {analytics.barberUtilization.map((b) => {
                  const bookedH = (b.bookedMinutes / 60).toFixed(1);
                  const availH = (b.availableMinutes / 60).toFixed(1);
                  return (
                    <div
                      key={b.barberId}
                      className="border border-white/[0.08] bg-[#18181C]/60 p-3.5"
                    >
                      <div className="flex items-start justify-between gap-3 mb-2">
                        <div>
                          <div className="text-sm font-medium text-[#F3EFE6]">
                            {b.name}
                          </div>
                          <div className="flex items-center gap-2 text-xs text-[#9A968E] mt-0.5">
                            <span>{b.grade}</span>
                            <span>·</span>
                            <span className="inline-flex items-center gap-1 text-[#C9A96E]">
                              <Star className="w-3 h-3 fill-[#C9A96E]" />
                              {b.ratingAvg.toFixed(1)}
                            </span>
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="font-mono text-sm text-[#C9A96E]">
                            {b.utilizationPct}%
                          </div>
                          <div className="font-mono text-[10px] text-[#9A968E]">
                            {bookedH} / {availH} ч
                          </div>
                        </div>
                      </div>

                      <div className="h-1.5 w-full bg-white/[0.06] overflow-hidden">
                        <div
                          className="h-full bg-[#C9A96E] transition-all duration-500"
                          style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                        />
                      </div>

                      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-[#9A968E]">
                        <span>Записей: {b.bookingsCount} (завершено {b.completedCount})</span>
                        <span>
                          Факт: {formatPrice(b.actualRevenueUzs)}
                        </span>
                      </div>
                    </div>
                  );
                })}
                {analytics.barberUtilization.length === 0 ? (
                  <p className="text-sm text-[#9A968E]">Нет мастеров для отображения.</p>
                ) : null}
              </div>
            </div>

            <div className="xl:col-span-6 bg-[#111114] border border-white/[0.11] p-5 sm:p-6">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                ПОПУЛЯРНОСТЬ
              </div>
              <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5 mb-5">
                Топ услуг
              </h2>

              {analytics.topServices.length === 0 ? (
                <p className="text-sm text-[#9A968E]">
                  За выбранный период нет активных или завершённых записей.
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-white/[0.11] font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E] text-left">
                        <th className="py-2.5 pr-3">Услуга</th>
                        <th className="py-2.5 px-2 text-right">Кол-во</th>
                        <th className="py-2.5 px-2 text-right">Выручка</th>
                        <th className="py-2.5 pl-2 text-right">Доля</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-white/[0.06]">
                      {analytics.topServices.map((s) => (
                        <tr key={s.serviceId} className="hover:bg-white/[0.02]">
                          <td className="py-3 pr-3">
                            <div className="text-[#F3EFE6]">{s.name}</div>
                            <div className="font-mono text-[10px] text-[#9A968E]">
                              {CATEGORY_LABELS[s.category] ?? s.category}
                            </div>
                          </td>
                          <td className="py-3 px-2 text-right font-mono text-[#F3EFE6]">
                            {s.count}
                            <span className="block text-[10px] text-[#9A968E]">
                              зав. {s.completedCount}
                            </span>
                          </td>
                          <td className="py-3 px-2 text-right font-mono text-[#F3EFE6] whitespace-nowrap">
                            {formatPrice(s.revenueUzs)}
                          </td>
                          <td className="py-3 pl-2 text-right font-mono text-[#C9A96E]">
                            {s.sharePct}%
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>

          {/* Heatmap */}
          <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  ПИКОВЫЕ ЧАСЫ (ASIA/TASHKENT)
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5">
                  Тепловая карта загрузки
                </h2>
              </div>
              <div className="flex items-center gap-2 font-mono text-[10px] text-[#9A968E]">
                <span>0</span>
                <span className="w-4 h-4 border border-white/[0.08]" style={{ background: heatColor(0, 1) }} />
                <span className="w-4 h-4" style={{ background: heatColor(1, 4) }} />
                <span className="w-4 h-4" style={{ background: heatColor(2, 4) }} />
                <span className="w-4 h-4" style={{ background: heatColor(3, 4) }} />
                <span className="w-4 h-4" style={{ background: heatColor(4, 4) }} />
                <span>{analytics.heatmap.maxCount}</span>
              </div>
            </div>

            <div className="overflow-x-auto">
              <div className="min-w-[640px] space-y-1.5">
                <div className="grid grid-cols-[44px_repeat(12,minmax(0,1fr))] gap-1.5">
                  <div />
                  {analytics.heatmap.hours.map((h) => (
                    <div
                      key={h}
                      className="text-center font-mono text-[10px] text-[#9A968E]"
                    >
                      {String(h).padStart(2, "0")}:00
                    </div>
                  ))}
                </div>

                {analytics.heatmap.days.map((day) => (
                  <div
                    key={day.dayIndex}
                    className="grid grid-cols-[44px_repeat(12,minmax(0,1fr))] gap-1.5 items-center"
                  >
                    <div className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#9A968E]">
                      {day.label}
                    </div>
                    {analytics.heatmap.hours.map((hour) => {
                      const cell = analytics.heatmap.cells.find(
                        (c) => c.dayIndex === day.dayIndex && c.hour === hour
                      );
                      const count = cell?.count ?? 0;
                      const isBright =
                        analytics.heatmap.maxCount > 0 &&
                        count / analytics.heatmap.maxCount >= 0.65;
                      return (
                        <div
                          key={`${day.dayIndex}-${hour}`}
                          title={`${day.label}, ${String(hour).padStart(2, "0")}:00 — записей: ${count}`}
                          className={cn(
                            "h-10 flex items-center justify-center font-mono text-xs border border-white/[0.06] transition-transform hover:scale-[1.04]",
                            isBright ? "text-[#09090B] font-medium" : "text-[#F3EFE6]/75"
                          )}
                          style={{
                            background: heatColor(count, analytics.heatmap.maxCount),
                          }}
                        >
                          {count > 0 ? count : "·"}
                        </div>
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
