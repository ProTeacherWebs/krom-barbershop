"use client";

import { useCallback, useEffect, useState } from "react";
import { Calendar, Clock, RefreshCw, Repeat, Star, TrendingUp } from "lucide-react";
import type { AdminAnalyticsResult } from "@/lib/analytics";
import { cn, formatPrice } from "@/lib/utils";

interface ReviewItem {
  id: string;
  authorName: string;
  rating: number;
  comment: string;
  serviceName: string | null;
  adminReply: string | null;
  isPublished: boolean;
  createdAt: string;
}

interface BarberMeta {
  id: string;
  name: string;
  grade: string;
  ratingAvg: number;
  reviewsCount: number;
}

function getTodayIso(): string {
  const shifted = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

function shiftIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export function BarberStatsView() {
  const today = getTodayIso();
  const [preset, setPreset] = useState<"today" | "7d" | "30d" | "month" | "custom">("30d");
  const [from, setFrom] = useState(() => shiftIso(today, -29));
  const [to, setTo] = useState(today);

  const [analytics, setAnalytics] = useState<AdminAnalyticsResult | null>(null);
  const [barber, setBarber] = useState<BarberMeta | null>(null);
  const [reviews, setReviews] = useState<ReviewItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ from, to });
      const res = await fetch(`/api/barber/stats?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить статистику");
        return;
      }
      setAnalytics(data.analytics);
      setBarber(data.barber);
      setReviews(data.reviews ?? []);
    } catch {
      setError("Ошибка сети при загрузке статистики");
    } finally {
      setLoading(false);
    }
  }, [from, to]);

  useEffect(() => {
    loadStats();
  }, [loadStats]);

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
      setFrom(`${t.slice(0, 7)}-01`);
      setTo(t);
    }
  }

  const utilization = analytics?.barberUtilization[0]?.utilizationPct ?? 0;

  return (
    <div className="space-y-8">
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            05 / ЛИЧНЫЕ ПОКАЗАТЕЛИ
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Статистика и отзывы
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Ваши записи, выручка, загрузка графика, возвращаемость и оценки клиентов.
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
                "px-3 py-2 font-mono text-[10px] uppercase border cursor-pointer",
                preset === item.id
                  ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                  : "border-white/[0.11] text-[#9A968E]"
              )}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            onClick={loadStats}
            className="p-2 border border-white/[0.11] text-[#9A968E] hover:text-[#C9A96E] cursor-pointer"
          >
            <RefreshCw className={cn("w-4 h-4", loading && "animate-spin")} />
          </button>
        </div>
      </div>

      <div className="bg-[#111114] border border-white/[0.11] p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-md">
        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase text-[#9A968E]">
            С даты
          </span>
          <input
            type="date"
            value={from}
            onChange={(e) => {
              setPreset("custom");
              setFrom(e.target.value);
            }}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
          />
        </label>
        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase text-[#9A968E]">
            По дату
          </span>
          <input
            type="date"
            value={to}
            onChange={(e) => {
              setPreset("custom");
              setTo(e.target.value);
            }}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
          />
        </label>
      </div>

      {error ? (
        <div className="border border-red-500/40 bg-red-500/10 p-4 text-sm text-red-200">
          {error}
        </div>
      ) : null}

      {analytics ? (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Записей за период
                </span>
                <Calendar className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">
                {analytics.summary.totalBookings}
              </div>
              <div className="text-xs text-[#9A968E] mt-1.5">
                Завершено: {analytics.summary.completedCount} · Отмены:{" "}
                {analytics.summary.cancelledCount} · Неявки: {analytics.summary.noShowCount}
              </div>
            </div>

            <div className="bg-[#111114] border border-[#C9A96E]/35 p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] uppercase text-[#C9A96E]">
                  Выручка (факт)
                </span>
                <TrendingUp className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <div className="font-mono text-2xl sm:text-3xl text-[#F3EFE6]">
                {formatPrice(analytics.summary.actualRevenueUzs)}
              </div>
              <div className="text-xs text-[#9A968E] mt-1.5">
                Прогноз: {formatPrice(analytics.summary.forecastRevenueUzs)}
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Загрузка графика
                </span>
                <Clock className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">{utilization}%</div>
              <div className="h-1.5 bg-white/[0.06] mt-3 overflow-hidden">
                <div
                  className="h-full bg-[#C9A96E]"
                  style={{ width: `${Math.min(100, utilization)}%` }}
                />
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Рейтинг
                </span>
                <Star className="w-4 h-4 text-[#C9A96E] fill-[#C9A96E]" />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">
                {barber ? barber.ratingAvg.toFixed(2) : "—"}
              </div>
              <div className="text-xs text-[#9A968E] mt-1.5">
                Опубликованных отзывов: {barber?.reviewsCount ?? 0}
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Возвращаемость
                </span>
                <Repeat className="w-4 h-4 text-[#C9A96E]" />
              </div>
              <div className="font-mono text-3xl text-[#F3EFE6]">
                {analytics.retention.retentionRatePct}%
              </div>
              <div className="text-xs text-[#9A968E] mt-1.5">
                Повторных: {analytics.retention.returningClients} из{" "}
                {analytics.retention.totalClients}
              </div>
            </div>

            <div className="bg-[#111114] border border-white/[0.11] p-5">
              <div className="flex items-center justify-between mb-2">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Средний чек
                </span>
                <TrendingUp className="w-4 h-4 text-[#9A968E]" />
              </div>
              <div className="font-mono text-2xl sm:text-3xl text-[#F3EFE6]">
                {formatPrice(analytics.summary.averageCheckUzs)}
              </div>
            </div>
          </div>

          {/* Top services */}
          {analytics.topServices.length > 0 ? (
            <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6">
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                ПОПУЛЯРНЫЕ УСЛУГИ
              </div>
              <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5 mb-4">
                Структура записей
              </h2>
              <div className="space-y-3">
                {analytics.topServices.map((s) => (
                  <div key={s.serviceId} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="text-[#F3EFE6]">{s.name}</span>
                      <span className="font-mono text-xs text-[#C9A96E]">
                        {s.count} шт. · {formatPrice(s.revenueUzs)} ({s.sharePct}%)
                      </span>
                    </div>
                    <div className="h-1.5 bg-white/[0.06]">
                      <div
                        className="h-full bg-[#C9A96E]"
                        style={{ width: `${Math.min(100, s.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* Reviews */}
          <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6 space-y-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                ОБРАТНАЯ СВЯЗЬ
              </div>
              <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5">
                Мои отзывы ({reviews.length})
              </h2>
            </div>

            {reviews.length === 0 ? (
              <p className="text-sm text-[#9A968E]">Отзывов пока нет.</p>
            ) : (
              <div className="space-y-3">
                {reviews.map((r) => (
                  <div
                    key={r.id}
                    className="p-4 bg-[#18181C] border border-white/[0.08] space-y-2"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-medium text-[#F3EFE6]">
                          {r.authorName}
                        </span>
                        <div className="flex gap-0.5">
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={cn(
                                "w-3 h-3",
                                i < r.rating
                                  ? "fill-[#C9A96E] text-[#C9A96E]"
                                  : "text-white/20"
                              )}
                            />
                          ))}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 font-mono text-[10px] text-[#9A968E]">
                        <span>{new Date(r.createdAt).toLocaleDateString("ru-RU")}</span>
                        <span
                          className={cn(
                            "px-1.5 py-0.5 border uppercase",
                            r.isPublished
                              ? "border-emerald-500/40 text-emerald-300"
                              : "border-white/20 text-[#9A968E]"
                          )}
                        >
                          {r.isPublished ? "На сайте" : "Скрыт"}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-[#F3EFE6]/90">{r.comment}</p>
                    {r.adminReply ? (
                      <div className="border-l-2 border-[#C9A96E] pl-3 text-xs text-[#9A968E]">
                        Ответ клуба: {r.adminReply}
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      ) : null}
    </div>
  );
}
