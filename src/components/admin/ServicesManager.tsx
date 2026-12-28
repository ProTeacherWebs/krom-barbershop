"use client";

import { useCallback, useEffect, useState } from "react";
import { Edit3, Plus, RefreshCw, Search, Star, Trash2, X } from "lucide-react";
import { cn, formatDuration, formatPrice } from "@/lib/utils";

type ServiceCategory = "HAIRCUTS" | "BEARD" | "COMBOS" | "CARE";

interface ServiceRecord {
  id: string;
  slug: string;
  name: string;
  category: ServiceCategory;
  description: string;
  durationMin: number;
  priceUzs: number;
  isPopular: boolean;
  isActive: boolean;
  sortOrder: number;
  barbers: Array<{ barberId: string }>;
  _count: { bookings: number };
}

interface BarberOption {
  id: string;
  name: string;
  grade: string;
  isActive: boolean;
}

const CATEGORY_META: Record<ServiceCategory, string> = {
  HAIRCUTS: "Стрижки",
  BEARD: "Борода и бритьё",
  COMBOS: "Комплексы",
  CARE: "Уход",
};

export function ServicesManager() {
  const [services, setServices] = useState<ServiceRecord[]>([]);
  const [barbers, setBarbers] = useState<BarberOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<ServiceCategory | "ALL">("ALL");
  const [search, setSearch] = useState("");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ServiceRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [category, setCategory] = useState<ServiceCategory>("HAIRCUTS");
  const [description, setDescription] = useState("");
  const [durationMin, setDurationMin] = useState(60);
  const [priceUzs, setPriceUzs] = useState(200000);
  const [sortOrder, setSortOrder] = useState(0);
  const [isPopular, setIsPopular] = useState(false);
  const [isActive, setIsActive] = useState(true);
  const [barberIds, setBarberIds] = useState<string[]>([]);

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/services", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить услуги");
        return;
      }
      setServices(data.services ?? []);
      setBarbers(data.barbers ?? []);
    } catch {
      setError("Ошибка сети при загрузке услуг");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setName("");
    setSlug("");
    setCategory("HAIRCUTS");
    setDescription("");
    setDurationMin(60);
    setPriceUzs(200000);
    setSortOrder(services.length + 1);
    setIsPopular(false);
    setIsActive(true);
    setBarberIds(barbers.filter((b) => b.isActive).map((b) => b.id));
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(s: ServiceRecord) {
    setEditing(s);
    setName(s.name);
    setSlug(s.slug);
    setCategory(s.category);
    setDescription(s.description);
    setDurationMin(s.durationMin);
    setPriceUzs(s.priceUzs);
    setSortOrder(s.sortOrder);
    setIsPopular(s.isPopular);
    setIsActive(s.isActive);
    setBarberIds(s.barbers.map((b) => b.barberId));
    setFormError(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);

    const payload = {
      name,
      slug,
      category,
      description,
      durationMin: Number(durationMin),
      priceUzs: Number(priceUzs),
      sortOrder: Number(sortOrder),
      isPopular,
      isActive,
      barberIds,
    };

    try {
      const url = editing
        ? `/api/admin/services/${editing.id}`
        : "/api/admin/services";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error ?? "Не удалось сохранить услугу");
        return;
      }
      setModalOpen(false);
      setNotice(editing ? "Услуга обновлена" : "Услуга создана");
      await loadData();
    } catch {
      setFormError("Ошибка сети при сохранении");
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(s: ServiceRecord) {
    if (!window.confirm(`Удалить услугу «${s.name}»?`)) return;
    setError(null);
    setNotice(null);
    const res = await fetch(`/api/admin/services/${s.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "Не удалось удалить услугу");
      return;
    }
    setNotice(`Услуга «${s.name}» удалена`);
    await loadData();
  }

  async function quickPatch(id: string, body: Record<string, boolean>) {
    const res = await fetch(`/api/admin/services/${id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    if (res.ok) await loadData();
  }

  const filtered = services.filter((s) => {
    if (categoryFilter !== "ALL" && s.category !== categoryFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        s.name.toLowerCase().includes(q) || s.slug.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            04 / ПРАЙС-ЛИСТ
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Услуги и цены
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Категории, длительность, стоимость в сумах и привязка к мастерам.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Добавить услугу</span>
        </button>
      </div>

      {/* Category tabs + search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {(["ALL", "HAIRCUTS", "BEARD", "COMBOS", "CARE"] as const).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategoryFilter(cat)}
              className={cn(
                "px-3 py-2 font-mono text-[10px] uppercase tracking-[0.16em] border cursor-pointer",
                categoryFilter === cat
                  ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                  : "border-white/[0.11] text-[#9A968E] hover:text-[#F3EFE6]"
              )}
            >
              {cat === "ALL" ? "Все" : CATEGORY_META[cat]}
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-64">
          <Search className="w-3.5 h-3.5 text-[#9A968E] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Поиск услуги..."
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

      {loading ? (
        <div className="h-56 bg-[#111114] border border-white/[0.08] flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase">
          <RefreshCw className="w-4 h-4 animate-spin mr-2" />
          Загрузка...
        </div>
      ) : (
        <div className="bg-[#111114] border border-white/[0.11] overflow-x-auto">
          <table className="w-full text-sm min-w-[780px]">
            <thead>
              <tr className="border-b border-white/[0.11] font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E] text-left">
                <th className="py-3 px-4">Услуга</th>
                <th className="py-3 px-3">Категория</th>
                <th className="py-3 px-3">Длит.</th>
                <th className="py-3 px-3 text-right">Цена</th>
                <th className="py-3 px-3 text-center">Мастера</th>
                <th className="py-3 px-3 text-center">Статус</th>
                <th className="py-3 px-4 text-right">Действия</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/[0.06]">
              {filtered.map((s) => (
                <tr key={s.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <span className="text-[#F3EFE6] font-medium">{s.name}</span>
                      {s.isPopular ? (
                        <Star className="w-3.5 h-3.5 fill-[#C9A96E] text-[#C9A96E]" />
                      ) : null}
                    </div>
                    <div className="font-mono text-[10px] text-[#9A968E]">
                      {s.slug} · записей: {s._count.bookings}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-xs text-[#9A968E]">
                    {CATEGORY_META[s.category]}
                  </td>
                  <td className="py-3 px-3 font-mono text-xs text-[#F3EFE6]">
                    {formatDuration(s.durationMin)}
                  </td>
                  <td className="py-3 px-3 text-right font-mono text-[#C9A96E] whitespace-nowrap">
                    {formatPrice(s.priceUzs)}
                  </td>
                  <td className="py-3 px-3 text-center font-mono text-xs text-[#F3EFE6]">
                    {s.barbers.length}
                  </td>
                  <td className="py-3 px-3 text-center">
                    <button
                      type="button"
                      onClick={() => quickPatch(s.id, { isActive: !s.isActive })}
                      className={cn(
                        "px-2 py-0.5 border font-mono text-[10px] uppercase cursor-pointer",
                        s.isActive
                          ? "border-emerald-500/40 text-emerald-300"
                          : "border-white/20 text-[#9A968E]"
                      )}
                    >
                      {s.isActive ? "Активна" : "Скрыта"}
                    </button>
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-end gap-1.5">
                      <button
                        type="button"
                        onClick={() => quickPatch(s.id, { isPopular: !s.isPopular })}
                        title="Популярная услуга"
                        className={cn(
                          "p-1.5 border cursor-pointer",
                          s.isPopular
                            ? "border-[#C9A96E]/50 text-[#C9A96E]"
                            : "border-white/15 text-[#9A968E]"
                        )}
                      >
                        <Star className={cn("w-3.5 h-3.5", s.isPopular && "fill-[#C9A96E]")} />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        className="p-1.5 border border-[#C9A96E]/40 text-[#C9A96E] hover:bg-[#C9A96E]/15 cursor-pointer"
                        title="Редактировать"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(s)}
                        className="p-1.5 border border-white/15 text-[#9A968E] hover:text-red-300 hover:border-red-500/40 cursor-pointer"
                        title="Удалить"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filtered.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-[#9A968E]">
                    Услуги не найдены.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-xl max-h-[92vh] overflow-y-auto bg-[#111114] border border-white/[0.14] p-6">
            <div className="flex items-center justify-between mb-5 border-b border-white/[0.08] pb-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  {editing ? "РЕДАКТИРОВАНИЕ" : "НОВАЯ УСЛУГА"}
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6]">
                  {editing ? editing.name : "Добавить услугу"}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Название
                  </span>
                  <input
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Slug (URL)
                  </span>
                  <input
                    required
                    value={slug}
                    onChange={(e) => setSlug(e.target.value.toLowerCase())}
                    placeholder="signature-cut"
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Категория
                  </span>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ServiceCategory)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  >
                    {(Object.keys(CATEGORY_META) as ServiceCategory[]).map((k) => (
                      <option key={k} value={k}>
                        {CATEGORY_META[k]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Мин.
                  </span>
                  <input
                    type="number"
                    min={10}
                    max={300}
                    step={5}
                    value={durationMin}
                    onChange={(e) => setDurationMin(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Порядок
                  </span>
                  <input
                    type="number"
                    min={0}
                    value={sortOrder}
                    onChange={(e) => setSortOrder(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Цена (сум)
                </span>
                <input
                  type="number"
                  min={0}
                  step={5000}
                  value={priceUzs}
                  onChange={(e) => setPriceUzs(Number(e.target.value))}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Описание
                </span>
                <textarea
                  required
                  rows={3}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full p-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                />
              </label>

              <div className="flex flex-wrap gap-6">
                <label className="flex items-center gap-2 text-sm text-[#F3EFE6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isPopular}
                    onChange={(e) => setIsPopular(e.target.checked)}
                    className="accent-[#C9A96E] w-4 h-4"
                  />
                  <span>Популярная</span>
                </label>
                <label className="flex items-center gap-2 text-sm text-[#F3EFE6] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-[#C9A96E] w-4 h-4"
                  />
                  <span>Активна</span>
                </label>
              </div>

              <div className="space-y-2 border-t border-white/[0.08] pt-4">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                    МАСТЕРА ({barberIds.length})
                  </span>
                  <div className="flex gap-3 font-mono text-[10px] uppercase">
                    <button
                      type="button"
                      onClick={() => setBarberIds(barbers.map((b) => b.id))}
                      className="text-[#C9A96E] cursor-pointer"
                    >
                      Выбрать всех
                    </button>
                    <button
                      type="button"
                      onClick={() => setBarberIds([])}
                      className="text-[#9A968E] cursor-pointer"
                    >
                      Снять всех
                    </button>
                  </div>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 p-3 bg-[#18181C] border border-white/[0.08] max-h-40 overflow-y-auto">
                  {barbers.map((b) => (
                    <label
                      key={b.id}
                      className="flex items-center gap-2 text-xs text-[#F3EFE6] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={barberIds.includes(b.id)}
                        onChange={() =>
                          setBarberIds((prev) =>
                            prev.includes(b.id)
                              ? prev.filter((id) => id !== b.id)
                              : [...prev, b.id]
                          )
                        }
                        className="accent-[#C9A96E]"
                      />
                      <span className="truncate">{b.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              {formError ? (
                <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                  {formError}
                </div>
              ) : null}

              <div className="flex justify-end gap-2 pt-2 border-t border-white/[0.08]">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 border border-white/[0.15] text-xs font-mono uppercase text-[#9A968E] cursor-pointer"
                >
                  Отмена
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] text-xs font-mono uppercase font-medium cursor-pointer disabled:opacity-50"
                >
                  {saving ? "Сохранение..." : "Сохранить"}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
