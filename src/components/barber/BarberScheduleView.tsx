"use client";

import { useCallback, useEffect, useState } from "react";
import { Plus, RefreshCw, Trash2, X } from "lucide-react";
import { cn } from "@/lib/utils";

type ExceptionType =
  | "DAY_OFF"
  | "VACATION"
  | "SICK_LEAVE"
  | "CUSTOM_HOURS"
  | "EXTRA_BREAK";
type ExceptionStatus = "APPROVED" | "PENDING" | "REJECTED";

interface WorkingDay {
  dayOfWeek: number;
  isWorking: boolean;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

interface ExceptionRecord {
  id: string;
  date: string;
  type: ExceptionType;
  status: ExceptionStatus;
  startTime: string | null;
  endTime: string | null;
  breakStart: string | null;
  breakEnd: string | null;
  reason: string | null;
  createdByRole: "ADMIN" | "BARBER";
}

const ORDERED_DAYS = [
  { dow: 1, label: "Понедельник" },
  { dow: 2, label: "Вторник" },
  { dow: 3, label: "Среда" },
  { dow: 4, label: "Четверг" },
  { dow: 5, label: "Пятница" },
  { dow: 6, label: "Суббота" },
  { dow: 0, label: "Воскресенье" },
];

const TYPE_LABELS: Record<ExceptionType, string> = {
  DAY_OFF: "Выходной",
  VACATION: "Отпуск",
  SICK_LEAVE: "Больничный",
  CUSTOM_HOURS: "Спец-часы",
  EXTRA_BREAK: "Доп. перерыв",
};

const STATUS_META: Record<ExceptionStatus, { label: string; cls: string }> = {
  APPROVED: { label: "Одобрено", cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200" },
  PENDING: { label: "На рассмотрении", cls: "border-amber-500/40 bg-amber-500/10 text-amber-200" },
  REJECTED: { label: "Отклонено", cls: "border-red-500/40 bg-red-500/10 text-red-200" },
};

function getTodayIso(): string {
  const shifted = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

export function BarberScheduleView() {
  const [workingHours, setWorkingHours] = useState<WorkingDay[]>([]);
  const [exceptions, setExceptions] = useState<ExceptionRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [exDate, setExDate] = useState(() => getTodayIso());
  const [exType, setExType] = useState<ExceptionType>("DAY_OFF");
  const [exStartTime, setExStartTime] = useState("12:00");
  const [exEndTime, setExEndTime] = useState("18:00");
  const [exBreakStart, setExBreakStart] = useState("15:00");
  const [exBreakEnd, setExBreakEnd] = useState("16:00");
  const [exReason, setExReason] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const loadSchedule = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/barber/schedule", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить график");
        return;
      }
      setWorkingHours(data.workingHours ?? []);
      setExceptions(data.exceptions ?? []);
    } catch {
      setError("Ошибка сети при загрузке графика");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSchedule();
  }, [loadSchedule]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/barber/schedule/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          date: exDate,
          type: exType,
          startTime: exType === "CUSTOM_HOURS" ? exStartTime : null,
          endTime: exType === "CUSTOM_HOURS" ? exEndTime : null,
          breakStart: exType === "EXTRA_BREAK" ? exBreakStart : null,
          breakEnd: exType === "EXTRA_BREAK" ? exBreakEnd : null,
          reason: exReason || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось отправить запрос");
        return;
      }
      setExReason("");
      setNotice("Запрос отправлен на подтверждение администратору");
      await loadSchedule();
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(id: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/barber/schedule/exceptions/${id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "Не удалось отменить запрос");
      return;
    }
    setNotice("Запрос отменён");
    await loadSchedule();
  }

  const byDow = new Map(workingHours.map((w) => [w.dayOfWeek, w]));

  return (
    <div className="space-y-8">
      <div className="border-b border-white/[0.11] pb-6">
        <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
          03 / ГРАФИК И ОТГУЛЫ
        </div>
        <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
          Мой график
        </h1>
        <p className="text-sm text-[#9A968E] mt-1">
          Просмотр регулярных смен и отправка запросов на выходной, отпуск, больничный или перерыв.
        </p>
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

      {/* Weekly overview */}
      <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6">
        <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
          РЕГУЛЯРНОЕ РАСПИСАНИЕ
        </div>
        <h2 className="font-serif text-2xl text-[#F3EFE6] mt-0.5 mb-4">
          Рабочая неделя
        </h2>

        {loading ? (
          <div className="h-32 flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" />
            Загрузка...
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-7 gap-2.5">
            {ORDERED_DAYS.map(({ dow, label }) => {
              const row = byDow.get(dow);
              const working = row?.isWorking ?? false;
              return (
                <div
                  key={dow}
                  className={cn(
                    "p-3.5 border space-y-1.5",
                    working
                      ? "border-[#C9A96E]/35 bg-[#18181C]"
                      : "border-white/[0.08] bg-[#09090B]/60 opacity-65"
                  )}
                >
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9A968E]">
                    {label}
                  </div>
                  {working && row ? (
                    <>
                      <div className="font-mono text-sm text-[#F3EFE6]">
                        {row.startTime} — {row.endTime}
                      </div>
                      <div className="font-mono text-[10px] text-[#C9A96E]">
                        {row.breakStart && row.breakEnd
                          ? `Обед ${row.breakStart}–${row.breakEnd}`
                          : "Без обеда"}
                      </div>
                    </>
                  ) : (
                    <div className="font-mono text-xs text-[#9A968E]">
                      Выходной
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Request form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-4 bg-[#111114] border border-white/[0.11] p-5 space-y-4 h-fit"
        >
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
              ЗАПРОС ИЗМЕНЕНИЯ
            </div>
            <h2 className="font-serif text-2xl text-[#F3EFE6]">
              Новое исключение
            </h2>
          </div>

          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase text-[#9A968E]">
              Дата
            </span>
            <input
              type="date"
              required
              value={exDate}
              onChange={(e) => setExDate(e.target.value)}
              className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
            />
          </label>

          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase text-[#9A968E]">
              Тип запроса
            </span>
            <select
              value={exType}
              onChange={(e) => setExType(e.target.value as ExceptionType)}
              className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
            >
              {(Object.keys(TYPE_LABELS) as ExceptionType[]).map((t) => (
                <option key={t} value={t}>
                  {TYPE_LABELS[t]}
                </option>
              ))}
            </select>
          </label>

          {exType === "CUSTOM_HOURS" ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Начало
                </span>
                <input
                  type="time"
                  required
                  value={exStartTime}
                  onChange={(e) => setExStartTime(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Конец
                </span>
                <input
                  type="time"
                  required
                  value={exEndTime}
                  onChange={(e) => setExEndTime(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                />
              </label>
            </div>
          ) : null}

          {exType === "EXTRA_BREAK" ? (
            <div className="grid grid-cols-2 gap-3">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  С
                </span>
                <input
                  type="time"
                  required
                  value={exBreakStart}
                  onChange={(e) => setExBreakStart(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  До
                </span>
                <input
                  type="time"
                  required
                  value={exBreakEnd}
                  onChange={(e) => setExBreakEnd(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                />
              </label>
            </div>
          ) : null}

          <label className="block space-y-1">
            <span className="font-mono text-[10px] uppercase text-[#9A968E]">
              Комментарий для администратора
            </span>
            <input
              value={exReason}
              onChange={(e) => setExReason(e.target.value)}
              placeholder="Причина запроса..."
              className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] inline-flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] font-medium cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{submitting ? "Отправка..." : "Отправить запрос"}</span>
          </button>
        </form>

        {/* Exceptions list */}
        <div className="xl:col-span-8 bg-[#111114] border border-white/[0.11] p-5 space-y-4">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
              МОИ ИСКЛЮЧЕНИЯ И ЗАПРОСЫ
            </div>
            <h2 className="font-serif text-2xl text-[#F3EFE6]">
              История ({exceptions.length})
            </h2>
          </div>

          <div className="divide-y divide-white/[0.06] border-t border-white/[0.08]">
            {exceptions.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#9A968E]">
                Исключений пока нет.
              </div>
            ) : (
              exceptions.map((ex) => {
                const sm = STATUS_META[ex.status];
                return (
                  <div
                    key={ex.id}
                    className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-sm text-[#F3EFE6]">
                          {ex.date}
                        </span>
                        <span className="px-2 py-0.5 border border-[#C9A96E]/35 text-[#C9A96E] font-mono text-[10px] uppercase">
                          {TYPE_LABELS[ex.type]}
                        </span>
                        <span
                          className={cn(
                            "px-2 py-0.5 border font-mono text-[10px] uppercase",
                            sm.cls
                          )}
                        >
                          {sm.label}
                        </span>
                      </div>
                      <div className="text-xs text-[#9A968E]">
                        {ex.type === "CUSTOM_HOURS" && ex.startTime && ex.endTime
                          ? `Смена: ${ex.startTime}–${ex.endTime}`
                          : null}
                        {ex.type === "EXTRA_BREAK" && ex.breakStart && ex.breakEnd
                          ? `Перерыв: ${ex.breakStart}–${ex.breakEnd}`
                          : null}
                        {ex.reason ? ` · ${ex.reason}` : ""}
                      </div>
                    </div>

                    {ex.status === "PENDING" ? (
                      <button
                        type="button"
                        onClick={() => handleDelete(ex.id)}
                        className="px-2.5 py-1.5 border border-white/15 text-[#9A968E] hover:text-red-300 hover:border-red-500/40 inline-flex items-center gap-1.5 font-mono text-[10px] uppercase cursor-pointer w-fit"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Отозвать</span>
                      </button>
                    ) : null}
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
