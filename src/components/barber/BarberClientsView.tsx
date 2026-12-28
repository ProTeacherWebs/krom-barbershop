"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText, RefreshCw, Save, Search, X } from "lucide-react";
import { cn, formatPrice } from "@/lib/utils";

type BookingStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";

interface ClientSummary {
  id: string;
  name: string;
  phone: string;
  telegramUsername: string | null;
  totalVisits: number;
  completedVisits: number;
  lastVisitAt: string | null;
  lastServiceName: string | null;
  totalSpentUzs: number;
  note: string;
  noteUpdatedAt: string | null;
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

const STATUS_LABELS: Record<BookingStatus, { label: string; cls: string }> = {
  PENDING: { label: "Ожидает", cls: "border-amber-500/40 text-amber-200" },
  CONFIRMED: { label: "Подтверждена", cls: "border-[#C9A96E]/50 text-[#E0C794]" },
  COMPLETED: { label: "Завершена", cls: "border-emerald-500/40 text-emerald-200" },
  CANCELLED: { label: "Отменена", cls: "border-white/20 text-[#9A968E]" },
  NO_SHOW: { label: "Неявка", cls: "border-red-500/40 text-red-200" },
};

function formatDateRu(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + 5 * 60 * 60 * 1000);
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const y = shifted.getUTCFullYear();
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${d}.${m}.${y} ${hh}:${mm}`;
}

export function BarberClientsView() {
  const [clients, setClients] = useState<ClientSummary[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ClientDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [noteDraft, setNoteDraft] = useState("");
  const [savingNote, setSavingNote] = useState(false);

  const loadClients = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set("q", search.trim());
      const res = await fetch(`/api/barber/clients?${qs.toString()}`, {
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить клиентов");
        return;
      }
      setClients(data.clients ?? []);
    } catch {
      setError("Ошибка сети при загрузке клиентов");
    } finally {
      setLoading(false);
    }
  }, [search]);

  useEffect(() => {
    loadClients();
  }, [loadClients]);

  const selectClient = useCallback(async (id: string) => {
    setSelectedId(id);
    setDetailLoading(true);
    setDetail(null);
    try {
      const res = await fetch(`/api/barber/clients/${id}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        setDetail(data);
        setNoteDraft(data.note ?? "");
      }
    } finally {
      setDetailLoading(false);
    }
  }, []);

  async function handleSaveNote() {
    if (!selectedId) return;
    setSavingNote(true);
    setNotice(null);
    setError(null);
    try {
      const res = await fetch(`/api/barber/clients/${selectedId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note: noteDraft }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось сохранить заметку");
        return;
      }
      setDetail((prev) =>
        prev ? { ...prev, note: data.note, noteUpdatedAt: data.noteUpdatedAt } : prev
      );
      setNotice("Приватная заметка сохранена");
      await loadClients();
    } finally {
      setSavingNote(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            02 / БАЗА КЛИЕНТОВ
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Мои клиенты
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            История прошлых визитов и ваши личные заметки о стрижках (видны только вам).
          </p>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="w-3.5 h-3.5 text-[#9A968E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск по имени или +998..."
            className="w-full h-10 pl-8 pr-3 bg-[#111114] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
          />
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

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Clients list */}
        <div className="xl:col-span-5 bg-[#111114] border border-white/[0.11] divide-y divide-white/[0.06] max-h-[70vh] overflow-y-auto">
          {loading ? (
            <div className="p-8 text-center text-[#9A968E] font-mono text-xs uppercase">
              <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
              Загрузка...
            </div>
          ) : clients.length === 0 ? (
            <div className="p-8 text-center text-sm text-[#9A968E]">
              Клиенты не найдены.
            </div>
          ) : (
            clients.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => selectClient(c.id)}
                className={cn(
                  "w-full text-left p-4 transition-colors cursor-pointer hover:bg-white/[0.03]",
                  selectedId === c.id && "bg-[#C9A96E]/10 border-l-2 border-[#C9A96E]"
                )}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-sm font-medium text-[#F3EFE6] truncate flex items-center gap-1.5">
                      <span>{c.name}</span>
                      {c.note ? (
                        <FileText className="w-3 h-3 text-[#C9A96E] shrink-0" />
                      ) : null}
                    </div>
                    <div className="font-mono text-[11px] text-[#9A968E] mt-0.5">
                      {c.phone}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div className="font-mono text-xs text-[#C9A96E]">
                      {c.totalVisits} виз.
                    </div>
                    <div className="font-mono text-[10px] text-[#9A968E]">
                      {formatPrice(c.totalSpentUzs)}
                    </div>
                  </div>
                </div>
                {c.lastServiceName ? (
                  <div className="text-xs text-[#9A968E] mt-1.5 truncate">
                    Последняя услуга: {c.lastServiceName}
                  </div>
                ) : null}
              </button>
            ))
          )}
        </div>

        {/* Selected client detail */}
        <div className="xl:col-span-7 bg-[#111114] border border-white/[0.11] p-5 sm:p-6">
          {!selectedId ? (
            <div className="h-64 flex items-center justify-center text-sm text-[#9A968E]">
              Выберите клиента из списка слева, чтобы открыть историю визитов и заметки.
            </div>
          ) : detailLoading ? (
            <div className="h-64 flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase">
              <RefreshCw className="w-4 h-4 animate-spin mr-2" />
              Загрузка карточки...
            </div>
          ) : detail ? (
            <div className="space-y-6">
              <div className="border-b border-white/[0.08] pb-4">
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  КАРТОЧКА КЛИЕНТА
                </div>
                <h2 className="font-serif text-3xl text-[#F3EFE6] mt-0.5">
                  {detail.client.name}
                </h2>
                <div className="font-mono text-xs text-[#9A968E] mt-1">
                  {detail.client.phone}
                  {detail.client.telegramUsername
                    ? ` · @${detail.client.telegramUsername}`
                    : ""}
                </div>
              </div>

              <div className="space-y-2.5">
                <label className="block font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                  Приватная заметка о стрижке
                </label>
                <textarea
                  rows={4}
                  value={noteDraft}
                  onChange={(e) => setNoteDraft(e.target.value)}
                  placeholder="Например: насадка 3 мм по бокам, естественный пробор слева, горячее полотенце без ментола..."
                  className="w-full p-3 bg-[#18181C] border border-white/[0.12] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] text-[#9A968E]">
                    {detail.noteUpdatedAt
                      ? `Обновлено: ${formatDateRu(detail.noteUpdatedAt)}`
                      : "Заметка ещё не сохранялась"}
                  </span>
                  <button
                    type="button"
                    disabled={savingNote}
                    onClick={handleSaveNote}
                    className="inline-flex items-center gap-2 px-4 py-2 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] font-mono text-[10px] uppercase font-medium cursor-pointer disabled:opacity-50"
                  >
                    <Save className="w-3.5 h-3.5" />
                    <span>{savingNote ? "Сохранение..." : "Сохранить"}</span>
                  </button>
                </div>
              </div>

              <div className="space-y-3 border-t border-white/[0.08] pt-5">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                  История визитов ({detail.bookings.length})
                </div>
                <div className="space-y-2">
                  {detail.bookings.map((bk) => (
                    <div
                      key={bk.id}
                      className="p-3.5 bg-[#18181C] border border-white/[0.08] flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <div className="text-sm text-[#F3EFE6] font-medium">
                          {bk.service.name}
                        </div>
                        <div className="font-mono text-[11px] text-[#9A968E]">
                          {formatDateRu(bk.startsAt)} · {bk.publicToken}
                        </div>
                        {bk.clientComment ? (
                          <div className="text-xs text-[#9A968E] italic mt-1">
                            «{bk.clientComment}»
                          </div>
                        ) : null}
                      </div>
                      <div className="text-left sm:text-right space-y-1">
                        <span
                          className={cn(
                            "inline-block px-2 py-0.5 border font-mono text-[9px] uppercase",
                            STATUS_LABELS[bk.status].cls
                          )}
                        >
                          {STATUS_LABELS[bk.status].label}
                        </span>
                        <div className="font-mono text-xs text-[#C9A96E]">
                          {formatPrice(bk.priceUzs)}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
