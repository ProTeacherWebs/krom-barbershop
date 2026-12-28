"use client";

import { useCallback, useEffect, useState } from "react";
import { Eye, EyeOff, MessageSquare, RefreshCw, Star, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

interface ReviewRecord {
  id: string;
  barberId: string;
  authorName: string;
  rating: number;
  comment: string;
  serviceName: string | null;
  adminReply: string | null;
  isPublished: boolean;
  createdAt: string;
  barber: { id: string; name: string; slug: string };
}

interface BarberOption {
  id: string;
  name: string;
  ratingAvg: number;
  reviewsCount: number;
}

interface ReviewStats {
  total: number;
  published: number;
  hidden: number;
  avgRating: number;
}

export function ReviewsManager() {
  const [reviews, setReviews] = useState<ReviewRecord[]>([]);
  const [barbers, setBarbers] = useState<BarberOption[]>([]);
  const [stats, setStats] = useState<ReviewStats>({
    total: 0,
    published: 0,
    hidden: 0,
    avgRating: 5,
  });

  const [barberFilter, setBarberFilter] = useState("");
  const [publishedFilter, setPublishedFilter] = useState<"all" | "true" | "false">("all");
  const [ratingFilter, setRatingFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [replyingId, setReplyingId] = useState<string | null>(null);
  const [replyDraft, setReplyDraft] = useState("");
  const [savingReply, setSavingReply] = useState(false);

  const loadReviews = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (barberFilter) qs.set("barberId", barberFilter);
      if (publishedFilter !== "all") qs.set("published", publishedFilter);
      if (ratingFilter) qs.set("rating", ratingFilter);

      const res = await fetch(`/api/admin/reviews?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить отзывы");
        return;
      }
      setReviews(data.reviews ?? []);
      setBarbers(data.barbers ?? []);
      if (data.stats) setStats(data.stats);
    } catch {
      setError("Ошибка сети при загрузке отзывов");
    } finally {
      setLoading(false);
    }
  }, [barberFilter, publishedFilter, ratingFilter]);

  useEffect(() => {
    loadReviews();
  }, [loadReviews]);

  async function togglePublished(r: ReviewRecord) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/reviews/${r.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isPublished: !r.isPublished }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "Не удалось обновить статус отзыва");
      return;
    }
    setNotice(
      !r.isPublished
        ? "Отзыв опубликован и учтён в рейтинге"
        : "Отзыв скрыт с сайта"
    );
    await loadReviews();
  }

  async function saveReply(id: string) {
    setSavingReply(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch(`/api/admin/reviews/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ adminReply: replyDraft.trim() || null }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось сохранить ответ");
        return;
      }
      setReplyingId(null);
      setReplyDraft("");
      setNotice("Ответ администратора сохранён");
      await loadReviews();
    } finally {
      setSavingReply(false);
    }
  }

  async function handleDelete(r: ReviewRecord) {
    if (!window.confirm(`Удалить отзыв от «${r.authorName}»?`)) return;
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/reviews/${r.id}`, { method: "DELETE" });
    if (!res.ok) {
      const data = await res.json();
      setError(data?.error ?? "Не удалось удалить отзыв");
      return;
    }
    setNotice("Отзыв удалён, рейтинг мастера пересчитан");
    await loadReviews();
  }

  return (
    <div className="space-y-6">
      <div className="border-b border-white/[0.11] pb-6">
        <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
          06 / МОДЕРАЦИЯ
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
          Отзывы клиентов
        </h1>
        <p className="text-sm text-[#9A968E] mt-1">
          Публикация, скрытие, ответы администратора и автоматический пересчёт рейтинга мастеров.
        </p>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#111114] border border-white/[0.11] p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
            Всего отзывов
          </div>
          <div className="font-mono text-2xl text-[#F3EFE6] mt-1">{stats.total}</div>
        </div>
        <div className="bg-[#111114] border border-white/[0.11] p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
            Опубликовано
          </div>
          <div className="font-mono text-2xl text-emerald-300 mt-1">
            {stats.published}
          </div>
        </div>
        <div className="bg-[#111114] border border-white/[0.11] p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
            Скрыто
          </div>
          <div className="font-mono text-2xl text-[#9A968E] mt-1">{stats.hidden}</div>
        </div>
        <div className="bg-[#111114] border border-[#C9A96E]/35 p-4">
          <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
            Средняя оценка
          </div>
          <div className="font-mono text-2xl text-[#F3EFE6] mt-1 flex items-center gap-1.5">
            <Star className="w-4 h-4 fill-[#C9A96E] text-[#C9A96E]" />
            {stats.avgRating.toFixed(2)}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-[#111114] border border-white/[0.11] p-4 grid grid-cols-1 sm:grid-cols-3 gap-3">
        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase text-[#9A968E]">
            Мастер
          </span>
          <select
            value={barberFilter}
            onChange={(e) => setBarberFilter(e.target.value)}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
          >
            <option value="">Все мастера</option>
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} ({b.ratingAvg.toFixed(1)})
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase text-[#9A968E]">
            Статус
          </span>
          <select
            value={publishedFilter}
            onChange={(e) =>
              setPublishedFilter(e.target.value as "all" | "true" | "false")
            }
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
          >
            <option value="all">Все</option>
            <option value="true">Опубликованные</option>
            <option value="false">Скрытые</option>
          </select>
        </label>

        <label className="space-y-1">
          <span className="block font-mono text-[10px] uppercase text-[#9A968E]">
            Оценка
          </span>
          <select
            value={ratingFilter}
            onChange={(e) => setRatingFilter(e.target.value)}
            className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
          >
            <option value="">Любая</option>
            {[5, 4, 3, 2, 1].map((r) => (
              <option key={r} value={String(r)}>
                {r} звёзд
              </option>
            ))}
          </select>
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

      {loading ? (
        <div className="h-56 bg-[#111114] border border-white/[0.08] flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase">
          <RefreshCw className="w-4 h-4 animate-spin mr-2" />
          Загрузка...
        </div>
      ) : reviews.length === 0 ? (
        <div className="bg-[#111114] border border-white/[0.11] py-12 text-center text-sm text-[#9A968E]">
          Отзывов по выбранным фильтрам не найдено.
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((r) => {
            const isReplying = replyingId === r.id;
            const dateStr = new Date(r.createdAt).toLocaleDateString("ru-RU");
            return (
              <div
                key={r.id}
                className={cn(
                  "bg-[#111114] border p-5 space-y-3",
                  r.isPublished ? "border-white/[0.11]" : "border-white/[0.06] opacity-75"
                )}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="text-base font-medium text-[#F3EFE6]">
                        {r.authorName}
                      </span>
                      <div className="flex items-center gap-0.5">
                        {Array.from({ length: 5 }).map((_, idx) => (
                          <Star
                            key={idx}
                            className={cn(
                              "w-3.5 h-3.5",
                              idx < r.rating
                                ? "fill-[#C9A96E] text-[#C9A96E]"
                                : "text-white/20"
                            )}
                          />
                        ))}
                      </div>
                      <span
                        className={cn(
                          "px-2 py-0.5 border font-mono text-[10px] uppercase",
                          r.isPublished
                            ? "border-emerald-500/40 text-emerald-300"
                            : "border-white/20 text-[#9A968E]"
                        )}
                      >
                        {r.isPublished ? "На сайте" : "Скрыт"}
                      </span>
                    </div>
                    <div className="font-mono text-[10px] text-[#9A968E] mt-1">
                      Мастер: <span className="text-[#C9A96E]">{r.barber.name}</span>
                      {r.serviceName ? ` · ${r.serviceName}` : ""} · {dateStr}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => togglePublished(r)}
                      className="px-2.5 py-1.5 border border-white/[0.14] text-[#F3EFE6] hover:border-[#C9A96E] inline-flex items-center gap-1.5 font-mono text-[10px] uppercase cursor-pointer"
                    >
                      {r.isPublished ? (
                        <>
                          <EyeOff className="w-3.5 h-3.5" />
                          <span>Скрыть</span>
                        </>
                      ) : (
                        <>
                          <Eye className="w-3.5 h-3.5" />
                          <span>Опубликовать</span>
                        </>
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReplyingId(isReplying ? null : r.id);
                        setReplyDraft(r.adminReply ?? "");
                      }}
                      className="px-2.5 py-1.5 border border-[#C9A96E]/45 text-[#C9A96E] hover:bg-[#C9A96E]/15 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" />
                      <span>Ответить</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(r)}
                      className="p-1.5 border border-white/[0.14] text-[#9A968E] hover:text-red-300 hover:border-red-500/40 cursor-pointer"
                      title="Удалить"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-sm text-[#F3EFE6]/90 leading-relaxed">
                  {r.comment}
                </p>

                {r.adminReply && !isReplying ? (
                  <div className="border-l-2 border-[#C9A96E] bg-[#18181C] px-4 py-3 text-xs text-[#F3EFE6]/85">
                    <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#C9A96E] mb-1">
                      Ответ клуба
                    </div>
                    {r.adminReply}
                  </div>
                ) : null}

                {isReplying ? (
                  <div className="pt-2 space-y-2 border-t border-white/[0.08]">
                    <textarea
                      rows={2}
                      value={replyDraft}
                      onChange={(e) => setReplyDraft(e.target.value)}
                      placeholder="Напишите официальный ответ клуба..."
                      className="w-full p-3 bg-[#18181C] border border-white/[0.14] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
                    />
                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setReplyingId(null)}
                        className="px-3 py-1.5 border border-white/[0.14] text-xs font-mono uppercase text-[#9A968E] cursor-pointer"
                      >
                        Отмена
                      </button>
                      <button
                        type="button"
                        disabled={savingReply}
                        onClick={() => saveReply(r.id)}
                        className="px-4 py-1.5 bg-[#C9A96E] text-[#09090B] text-xs font-mono uppercase font-medium cursor-pointer disabled:opacity-50"
                      >
                        {savingReply ? "Сохранение..." : "Сохранить ответ"}
                      </button>
                    </div>
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
