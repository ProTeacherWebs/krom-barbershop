"use client";

import { useCallback, useEffect, useState } from "react";
import { Check, Plus, RefreshCw, Save, Trash2, X, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";

type ExceptionType =
  | "DAY_OFF"
  | "VACATION"
  | "SICK_LEAVE"
  | "CUSTOM_HOURS"
  | "EXTRA_BREAK";
type ExceptionStatus = "APPROVED" | "PENDING" | "REJECTED";

interface BarberOption {
  id: string;
  name: string;
  grade: string;
  isActive: boolean;
}

interface WorkingDayRow {
  dayOfWeek: number;
  isWorking: boolean;
  startTime: string;
  endTime: string;
  breakStart: string | null;
  breakEnd: string | null;
}

interface ExceptionRecord {
  id: string;
  barberId: string;
  date: string;
  type: ExceptionType;
  status: ExceptionStatus;
  startTime: string | null;
  endTime: string | null;
  breakStart: string | null;
  breakEnd: string | null;
  reason: string | null;
  createdByRole: "ADMIN" | "BARBER";
  barber: { id: string; name: string };
}

const ORDERED_DAYS: Array<{ dow: number; label: string }> = [
  { dow: 1, label: "Понедельник" },
  { dow: 2, label: "Вторник" },
  { dow: 3, label: "Среда" },
  { dow: 4, label: "Четверг" },
  { dow: 5, label: "Пятница" },
  { dow: 6, label: "Суббота" },
  { dow: 0, label: "Воскресенье" },
];

const EXCEPTION_TYPE_LABELS: Record<ExceptionType, string> = {
  DAY_OFF: "Выходной",
  VACATION: "Отпуск",
  SICK_LEAVE: "Больничный",
  CUSTOM_HOURS: "Спец-часы",
  EXTRA_BREAK: "Доп. перерыв",
};

const EXCEPTION_STATUS_META: Record<
  ExceptionStatus,
  { label: string; cls: string }
> = {
  APPROVED: {
    label: "Одобрено",
    cls: "border-emerald-500/40 bg-emerald-500/10 text-emerald-200",
  },
  PENDING: {
    label: "На рассмотрении",
    cls: "border-amber-500/40 bg-amber-500/10 text-amber-200",
  },
  REJECTED: {
    label: "Отклонено",
    cls: "border-red-500/40 bg-red-500/10 text-red-200",
  },
};

function getTodayIso(): string {
  const shifted = new Date(Date.now() + 5 * 60 * 60 * 1000);
  return `${shifted.getUTCFullYear()}-${String(shifted.getUTCMonth() + 1).padStart(2, "0")}-${String(shifted.getUTCDate()).padStart(2, "0")}`;
}

export function SchedulesEditor() {
  const [barbers, setBarbers] = useState<BarberOption[]>([]);
  const [selectedBarberId, setSelectedBarberId] = useState<string>("");
  const [days, setDays] = useState<WorkingDayRow[]>([]);
  const [exceptions, setExceptions] = useState<ExceptionRecord[]>([]);
  const [exStatusFilter, setExStatusFilter] = useState<"ALL" | ExceptionStatus>("ALL");

  const [loading, setLoading] = useState(true);
  const [savingSchedule, setSavingSchedule] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Add exception form
  const [exDate, setExDate] = useState(() => getTodayIso());
  const [exType, setExType] = useState<ExceptionType>("DAY_OFF");
  const [exStartTime, setExStartTime] = useState("12:00");
  const [exEndTime, setExEndTime] = useState("19:00");
  const [exBreakStart, setExBreakStart] = useState("15:00");
  const [exBreakEnd, setExBreakEnd] = useState("16:00");
  const [exReason, setExReason] = useState("");
  const [creatingEx, setCreatingEx] = useState(false);

  const loadSchedules = useCallback(
    async (barberIdParam?: string) => {
      setLoading(true);
      setError(null);
      try {
        const qs = new URLSearchParams();
        if (barberIdParam) qs.set("barberId", barberIdParam);
        const res = await fetch(`/api/admin/schedules?${qs.toString()}`, {
          cache: "no-store",
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data?.error ?? "Не удалось загрузить расписание");
          return;
        }
        setBarbers(data.barbers ?? []);
        if (!barberIdParam && data.activeBarberId) {
          setSelectedBarberId(data.activeBarberId);
        }
        setDays(data.workingHours ?? []);
        setExceptions(data.exceptions ?? []);
      } catch {
        setError("Ошибка сети при загрузке расписания");
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    loadSchedules(selectedBarberId || undefined);
  }, [selectedBarberId, loadSchedules]);

  function updateDay(dow: number, patch: Partial<WorkingDayRow>) {
    setDays((prev) =>
      prev.map((d) => (d.dayOfWeek === dow ? { ...d, ...patch } : d))
    );
  }

  async function handleSaveSchedule() {
    if (!selectedBarberId || days.length !== 7) return;
    setSavingSchedule(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/schedules", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barberId: selectedBarberId,
          days: days.map((d) => ({
            dayOfWeek: d.dayOfWeek,
            isWorking: d.isWorking,
            startTime: d.startTime,
            endTime: d.endTime,
            breakStart: d.breakStart || null,
            breakEnd: d.breakEnd || null,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось сохранить график");
        return;
      }
      setNotice("Регулярный график мастера сохранён");
    } catch {
      setError("Ошибка сети при сохранении графика");
    } finally {
      setSavingSchedule(false);
    }
  }

  async function handleCreateException(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedBarberId) return;
    setCreatingEx(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/admin/schedules/exceptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          barberId: selectedBarberId,
          date: exDate,
          type: exType,
          status: "APPROVED",
          startTime: exType === "CUSTOM_HOURS" ? exStartTime : null,
          endTime: exType === "CUSTOM_HOURS" ? exEndTime : null,
          breakStart: exType === "EXTRA_BREAK" ? exBreakStart : null,
          breakEnd: exType === "EXTRA_BREAK" ? exBreakEnd : null,
          reason: exReason || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось добавить исключение");
        return;
      }
      setExReason("");
      setNotice("Исключение добавлено в график");
      await loadSchedules(selectedBarberId);
    } catch {
      setError("Ошибка сети при добавлении исключения");
    } finally {
      setCreatingEx(false);
    }
  }

  async function handleSetExceptionStatus(id: string, status: ExceptionStatus) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/schedules/exceptions/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "Не удалось обновить статус исключения");
      return;
    }
    setNotice(`Статус исключения: ${EXCEPTION_STATUS_META[status].label}`);
    await loadSchedules(selectedBarberId);
  }

  async function handleDeleteException(id: string) {
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/schedules/exceptions/${id}`, {
      method: "DELETE",
    });
    if (!res.ok) {
      const data = await res.json();
      setError(data?.error ?? "Не удалось удалить исключение");
      return;
    }
    setNotice("Исключение удалено");
    await loadSchedules(selectedBarberId);
  }

  const filteredExceptions = exceptions.filter((ex) =>
    exStatusFilter === "ALL" ? true : ex.status === exStatusFilter
  );

  const dayMap = new Map(days.map((d) => [d.dayOfWeek, d]));

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            05 / ГРАФИК РАБОТЫ
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Расписание и исключения
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Рабочие смены, обеды, выходные, отпуска, больничные и разовые изменения часов.
          </p>
        </div>

        <label className="space-y-1 w-full sm:w-64">
          <span className="block font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
            Выберите мастера
          </span>
          <select
            value={selectedBarberId}
            onChange={(e) => setSelectedBarberId(e.target.value)}
            className="w-full h-10 px-3 bg-[#111114] border border-[#C9A96E]/45 text-sm text-[#F3EFE6] focus:outline-none"
          >
            {barbers.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name} {!b.isActive ? "(скрыт)" : ""}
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

      {/* Regular Weekly Hours */}
      <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
              РЕГУЛЯРНАЯ НЕДЕЛЯ
            </div>
            <h2 className="font-serif text-2xl text-[#F3EFE6]">
              Рабочие часы и обед
            </h2>
          </div>

          <button
            type="button"
            disabled={savingSchedule || loading || !selectedBarberId}
            onClick={handleSaveSchedule}
            className="px-4 py-2 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] font-medium cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{savingSchedule ? "Сохранение..." : "Сохранить график"}</span>
          </button>
        </div>

        {loading ? (
          <div className="h-44 flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase">
            <RefreshCw className="w-4 h-4 animate-spin mr-2" />
            Загрузка...
          </div>
        ) : (
          <div className="divide-y divide-white/[0.06] border-t border-white/[0.08]">
            {ORDERED_DAYS.map(({ dow, label }) => {
              const row = dayMap.get(dow);
              if (!row) return null;
              return (
                <div
                  key={dow}
                  className={cn(
                    "py-3 grid grid-cols-1 md:grid-cols-12 gap-3 items-center",
                    !row.isWorking && "opacity-60"
                  )}
                >
                  <label className="md:col-span-3 flex items-center gap-3 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={row.isWorking}
                      onChange={(e) =>
                        updateDay(dow, { isWorking: e.target.checked })
                      }
                      className="accent-[#C9A96E] w-4 h-4"
                    />
                    <span className="text-sm text-[#F3EFE6] font-medium">
                      {label}
                    </span>
                  </label>

                  <div className="md:col-span-4 flex items-center gap-2">
                    <span className="font-mono text-[10px] uppercase text-[#9A968E] w-14">
                      Смена
                    </span>
                    <input
                      type="time"
                      disabled={!row.isWorking}
                      value={row.startTime}
                      onChange={(e) => updateDay(dow, { startTime: e.target.value })}
                      className="h-9 px-2 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6] font-mono"
                    />
                    <span className="text-[#9A968E]">—</span>
                    <input
                      type="time"
                      disabled={!row.isWorking}
                      value={row.endTime}
                      onChange={(e) => updateDay(dow, { endTime: e.target.value })}
                      className="h-9 px-2 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6] font-mono"
                    />
                  </div>

                  <div className="md:col-span-5 flex items-center gap-2 flex-wrap">
                    <span className="font-mono text-[10px] uppercase text-[#9A968E] w-14">
                      Обед
                    </span>
                    <input
                      type="time"
                      disabled={!row.isWorking}
                      value={row.breakStart ?? ""}
                      onChange={(e) =>
                        updateDay(dow, {
                          breakStart: e.target.value || null,
                        })
                      }
                      className="h-9 px-2 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6] font-mono"
                    />
                    <span className="text-[#9A968E]">—</span>
                    <input
                      type="time"
                      disabled={!row.isWorking}
                      value={row.breakEnd ?? ""}
                      onChange={(e) =>
                        updateDay(dow, {
                          breakEnd: e.target.value || null,
                        })
                      }
                      className="h-9 px-2 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6] font-mono"
                    />
                    {(row.breakStart || row.breakEnd) && row.isWorking ? (
                      <button
                        type="button"
                        onClick={() =>
                          updateDay(dow, { breakStart: null, breakEnd: null })
                        }
                        className="text-[10px] font-mono uppercase text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
                      >
                        убрать
                      </button>
                    ) : null}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add Exception + Exceptions List */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <form
          onSubmit={handleCreateException}
          className="xl:col-span-4 bg-[#111114] border border-white/[0.11] p-5 space-y-4 h-fit"
        >
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
              ДОБАВИТЬ ИСКЛЮЧЕНИЕ
            </div>
            <h2 className="font-serif text-2xl text-[#F3EFE6]">
              Выходной / отпуск / сдвиг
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
              Тип исключения
            </span>
            <select
              value={exType}
              onChange={(e) => setExType(e.target.value as ExceptionType)}
              className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
            >
              {(Object.keys(EXCEPTION_TYPE_LABELS) as ExceptionType[]).map((t) => (
                <option key={t} value={t}>
                  {EXCEPTION_TYPE_LABELS[t]}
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
                  Начало перерыва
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
                  Конец перерыва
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
              Причина / заметка
            </span>
            <input
              value={exReason}
              onChange={(e) => setExReason(e.target.value)}
              placeholder="Например: личный выходной"
              className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
            />
          </label>

          <button
            type="submit"
            disabled={creatingEx || !selectedBarberId}
            className="w-full h-10 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] inline-flex items-center justify-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] font-medium cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{creatingEx ? "Добавление..." : "Добавить"}</span>
          </button>
        </form>

        <div className="xl:col-span-8 bg-[#111114] border border-white/[0.11] p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                СПИСОК ИСКЛЮЧЕНИЙ
              </div>
              <h2 className="font-serif text-2xl text-[#F3EFE6]">
                Исключения графика ({filteredExceptions.length})
              </h2>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {(["ALL", "PENDING", "APPROVED", "REJECTED"] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setExStatusFilter(st)}
                  className={cn(
                    "px-2.5 py-1.5 font-mono text-[10px] uppercase border cursor-pointer",
                    exStatusFilter === st
                      ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                      : "border-white/[0.11] text-[#9A968E]"
                  )}
                >
                  {st === "ALL" ? "Все" : EXCEPTION_STATUS_META[st].label}
                </button>
              ))}
            </div>
          </div>

          <div className="divide-y divide-white/[0.06] border-t border-white/[0.08]">
            {filteredExceptions.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#9A968E]">
                Исключений по выбранному фильтру нет.
              </div>
            ) : (
              filteredExceptions.map((ex) => {
                const statusMeta = EXCEPTION_STATUS_META[ex.status];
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
                          {EXCEPTION_TYPE_LABELS[ex.type]}
                        </span>
                        <span
                          className={cn(
                            "px-2 py-0.5 border font-mono text-[10px] uppercase",
                            statusMeta.cls
                          )}
                        >
                          {statusMeta.label}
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
                        {ex.createdByRole === "BARBER" ? " · запрос мастера" : ""}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {ex.status !== "APPROVED" ? (
                        <button
                          type="button"
                          onClick={() => handleSetExceptionStatus(ex.id, "APPROVED")}
                          title="Одобрить"
                          className="p-1.5 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/15 cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                      {ex.status === "PENDING" ? (
                        <button
                          type="button"
                          onClick={() => handleSetExceptionStatus(ex.id, "REJECTED")}
                          title="Отклонить"
                          className="p-1.5 border border-amber-500/40 text-amber-300 hover:bg-amber-500/15 cursor-pointer"
                        >
                          <XCircle className="w-3.5 h-3.5" />
                        </button>
                      ) : null}
                      <button
                        type="button"
                        onClick={() => handleDeleteException(ex.id)}
                        title="Удалить"
                        className="p-1.5 border border-white/15 text-[#9A968E] hover:text-red-300 hover:border-red-500/40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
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
