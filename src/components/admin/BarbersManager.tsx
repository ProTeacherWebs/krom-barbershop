"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  Plus,
  RefreshCw,
  Star,
  Trash2,
  X,
} from "lucide-react";
import { cn, formatYears } from "@/lib/utils";

type GradeLevel = "BRAND" | "TOP" | "SENIOR" | "MASTER";

interface PortfolioDraft {
  imageUrl: string;
  caption: string;
  category: string;
  sortOrder: number;
}

interface BarberRecord {
  id: string;
  slug: string;
  name: string;
  firstName: string;
  lastName: string;
  grade: string;
  gradeLevel: GradeLevel;
  experienceYears: number;
  bio: string;
  approachQuote: string;
  specialties: string[];
  photoUrl: string;
  telegramChatId: string | null;
  sortOrder: number;
  isActive: boolean;
  ratingAvg: number;
  reviewsCount: number;
  user: { id: string; email: string } | null;
  portfolio: Array<{
    id: string;
    imageUrl: string;
    caption: string;
    category: string;
    sortOrder: number;
  }>;
  services: Array<{ serviceId: string }>;
  _count: { bookings: number; reviews: number };
}

interface ServiceOption {
  id: string;
  name: string;
  category: string;
  isActive: boolean;
}

const PHOTO_PRESETS = [
  "/images/barber-artem.jpg",
  "/images/barber-marat.jpg",
  "/images/barber-dmitry.jpg",
  "/images/barber-timur.jpg",
  "/images/barber-rustam.jpg",
  "/images/barber-sardor.jpg",
  "/images/barber-ilkhom.jpg",
  "/images/barber-farrukh.jpg",
];

const GRADE_OPTIONS: Array<{ value: GradeLevel; label: string }> = [
  { value: "BRAND", label: "Бренд-барбер" },
  { value: "TOP", label: "Топ-барбер" },
  { value: "SENIOR", label: "Старший барбер" },
  { value: "MASTER", label: "Барбер" },
];

export function BarbersManager() {
  const [barbers, setBarbers] = useState<BarberRecord[]>([]);
  const [services, setServices] = useState<ServiceOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BarberRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Form fields
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [slug, setSlug] = useState("");
  const [grade, setGrade] = useState("Барбер");
  const [gradeLevel, setGradeLevel] = useState<GradeLevel>("MASTER");
  const [experienceYears, setExperienceYears] = useState(3);
  const [bio, setBio] = useState("");
  const [approachQuote, setApproachQuote] = useState("");
  const [specialtiesText, setSpecialtiesText] = useState("");
  const [photoUrl, setPhotoUrl] = useState(PHOTO_PRESETS[0]);
  const [telegramChatId, setTelegramChatId] = useState("");
  const [sortOrder, setSortOrder] = useState(0);
  const [isActive, setIsActive] = useState(true);
  const [serviceIds, setServiceIds] = useState<string[]>([]);
  const [portfolio, setPortfolio] = useState<PortfolioDraft[]>([]);
  const [accountEmail, setAccountEmail] = useState("");
  const [accountPassword, setAccountPassword] = useState("");

  // New portfolio item inputs
  const [newImgUrl, setNewImgUrl] = useState("/images/work-classic.jpg");
  const [newImgCaption, setNewImgCaption] = useState("");
  const [newImgCategory, setNewImgCategory] = useState("Стрижка");

  const loadData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/admin/barbers", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить мастеров");
        return;
      }
      setBarbers(data.barbers ?? []);
      setServices(data.services ?? []);
    } catch {
      setError("Ошибка сети при загрузке мастеров");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  function openCreate() {
    setEditing(null);
    setFirstName("");
    setLastName("");
    setSlug("");
    setGrade("Барбер");
    setGradeLevel("MASTER");
    setExperienceYears(3);
    setBio("");
    setApproachQuote("");
    setSpecialtiesText("Фейд, Классика, Борода");
    setPhotoUrl(PHOTO_PRESETS[0]);
    setTelegramChatId("");
    setSortOrder(barbers.length + 1);
    setIsActive(true);
    setServiceIds(services.filter((s) => s.isActive).map((s) => s.id));
    setPortfolio([]);
    setAccountEmail("");
    setAccountPassword("");
    setFormError(null);
    setModalOpen(true);
  }

  function openEdit(b: BarberRecord) {
    setEditing(b);
    setFirstName(b.firstName);
    setLastName(b.lastName);
    setSlug(b.slug);
    setGrade(b.grade);
    setGradeLevel(b.gradeLevel);
    setExperienceYears(b.experienceYears);
    setBio(b.bio);
    setApproachQuote(b.approachQuote);
    setSpecialtiesText(b.specialties.join(", "));
    setPhotoUrl(b.photoUrl);
    setTelegramChatId(b.telegramChatId ?? "");
    setSortOrder(b.sortOrder);
    setIsActive(b.isActive);
    setServiceIds(b.services.map((s) => s.serviceId));
    setPortfolio(
      b.portfolio.map((p, idx) => ({
        imageUrl: p.imageUrl,
        caption: p.caption,
        category: p.category,
        sortOrder: idx,
      }))
    );
    setAccountEmail(b.user?.email ?? "");
    setAccountPassword("");
    setFormError(null);
    setModalOpen(true);
  }

  function toggleService(id: string) {
    setServiceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  function addPortfolioItem() {
    if (!newImgUrl.trim() || !newImgCaption.trim()) return;
    setPortfolio((prev) => [
      ...prev,
      {
        imageUrl: newImgUrl.trim(),
        caption: newImgCaption.trim(),
        category: newImgCategory.trim() || "Работа",
        sortOrder: prev.length,
      },
    ]);
    setNewImgCaption("");
  }

  function movePortfolioItem(index: number, delta: -1 | 1) {
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= portfolio.length) return;
    setPortfolio((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(nextIdx, 0, item);
      return copy.map((p, idx) => ({ ...p, sortOrder: idx }));
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setFormError(null);

    const payload = {
      firstName,
      lastName,
      name: `${firstName} ${lastName}`.trim(),
      slug,
      grade,
      gradeLevel,
      experienceYears: Number(experienceYears),
      bio,
      approachQuote,
      specialties: specialtiesText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean),
      photoUrl,
      telegramChatId: telegramChatId.trim() || null,
      sortOrder: Number(sortOrder),
      isActive,
      serviceIds,
      portfolio: portfolio.map((p, idx) => ({ ...p, sortOrder: idx })),
      accountEmail: accountEmail.trim(),
      accountPassword,
    };

    try {
      const url = editing
        ? `/api/admin/barbers/${editing.id}`
        : "/api/admin/barbers";
      const res = await fetch(url, {
        method: editing ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setFormError(data?.error ?? "Не удалось сохранить мастера");
        return;
      }
      setModalOpen(false);
      setNotice(editing ? "Профиль мастера обновлён" : "Новый мастер добавлен");
      await loadData();
    } catch {
      setFormError("Ошибка сети при сохранении");
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleActive(b: BarberRecord) {
    setNotice(null);
    setError(null);
    const res = await fetch(`/api/admin/barbers/${b.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ isActive: !b.isActive }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "Не удалось изменить статус");
      return;
    }
    setNotice(`${b.name}: ${!b.isActive ? "активирован" : "скрыт"}`);
    await loadData();
  }

  async function handleDelete(b: BarberRecord) {
    if (!window.confirm(`Удалить мастера «${b.name}»?`)) return;
    setNotice(null);
    setError(null);
    const res = await fetch(`/api/admin/barbers/${b.id}`, {
      method: "DELETE",
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data?.error ?? "Не удалось удалить мастера");
      return;
    }
    setNotice(`Мастер «${b.name}» удалён`);
    await loadData();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            03 / КОМАНДА
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Барберы
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Профили, портфолио, привязка услуг, Telegram Chat ID и доступ в ЛК мастера.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="px-4 py-2.5 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] font-medium cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>Добавить мастера</span>
        </button>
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
        <div className="h-64 bg-[#111114] border border-white/[0.08] flex items-center justify-center text-[#9A968E] font-mono text-xs uppercase tracking-[0.18em]">
          <RefreshCw className="w-4 h-4 animate-spin mr-2" />
          Загрузка...
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
          {barbers.map((b) => (
            <div
              key={b.id}
              className={cn(
                "bg-[#111114] border flex flex-col",
                b.isActive ? "border-white/[0.11]" : "border-white/[0.06] opacity-70"
              )}
            >
              <div className="p-4 flex gap-4 border-b border-white/[0.08]">
                <div className="relative w-20 h-24 shrink-0 bg-[#18181C] overflow-hidden border border-white/[0.08]">
                  <Image
                    src={b.photoUrl}
                    alt={b.name}
                    fill
                    className="object-cover"
                    sizes="80px"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2">
                    <h2 className="font-serif text-xl text-[#F3EFE6] truncate">
                      {b.name}
                    </h2>
                    <span
                      className={cn(
                        "shrink-0 px-1.5 py-0.5 border font-mono text-[9px] uppercase tracking-[0.12em]",
                        b.isActive
                          ? "border-emerald-500/40 text-emerald-300"
                          : "border-white/20 text-[#9A968E]"
                      )}
                    >
                      {b.isActive ? "Активен" : "Скрыт"}
                    </span>
                  </div>
                  <div className="text-xs text-[#C9A96E] mt-0.5">{b.grade}</div>
                  <div className="font-mono text-[10px] text-[#9A968E] mt-1">
                    {formatYears(b.experienceYears)} · slug: {b.slug}
                  </div>
                  <div className="flex items-center gap-3 mt-2 font-mono text-[11px] text-[#F3EFE6]">
                    <span className="inline-flex items-center gap-1 text-[#C9A96E]">
                      <Star className="w-3 h-3 fill-[#C9A96E]" />
                      {b.ratingAvg.toFixed(1)}
                    </span>
                    <span className="text-[#9A968E]">
                      отзывов: {b._count.reviews}
                    </span>
                    <span className="text-[#9A968E]">
                      записей: {b._count.bookings}
                    </span>
                  </div>
                </div>
              </div>

              <div className="p-4 text-xs text-[#9A968E] space-y-1.5 flex-1">
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]/70">
                    ЛК мастера:{" "}
                  </span>
                  <span className="text-[#F3EFE6]/85">
                    {b.user?.email ?? "не привязан"}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]/70">
                    Telegram Chat ID:{" "}
                  </span>
                  <span className="font-mono text-[#F3EFE6]/85">
                    {b.telegramChatId ?? "—"}
                  </span>
                </div>
                <div>
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]/70">
                    Услуг / Портфолио:{" "}
                  </span>
                  <span className="text-[#F3EFE6]/85">
                    {b.services.length} / {b.portfolio.length} фото
                  </span>
                </div>
              </div>

              <div className="p-3 border-t border-white/[0.08] flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => openEdit(b)}
                  className="px-3 py-1.5 border border-[#C9A96E]/45 text-[#C9A96E] hover:bg-[#C9A96E]/15 font-mono text-[10px] uppercase tracking-[0.14em] inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3 h-3" />
                  <span>Изменить</span>
                </button>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleToggleActive(b)}
                    className="px-2.5 py-1.5 border border-white/[0.12] text-[#9A968E] hover:text-[#F3EFE6] font-mono text-[10px] uppercase cursor-pointer"
                  >
                    {b.isActive ? "Скрыть" : "Включить"}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(b)}
                    className="p-1.5 border border-white/[0.12] text-[#9A968E] hover:text-red-300 hover:border-red-500/40 cursor-pointer"
                    title="Удалить"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal */}
      {modalOpen ? (
        <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-3xl max-h-[92vh] overflow-y-auto bg-[#111114] border border-white/[0.14] p-6">
            <div className="flex items-center justify-between mb-5 border-b border-white/[0.08] pb-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  {editing ? "РЕДАКТИРОВАНИЕ" : "НОВЫЙ МАСТЕР"}
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6]">
                  {editing ? editing.name : "Добавить барбера"}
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

            <form onSubmit={handleSubmit} className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Имя
                  </span>
                  <input
                    required
                    value={firstName}
                    onChange={(e) => setFirstName(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Фамилия
                  </span>
                  <input
                    required
                    value={lastName}
                    onChange={(e) => setLastName(e.target.value)}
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
                    placeholder="artem-volkov"
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Название грейда
                  </span>
                  <input
                    required
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Уровень
                  </span>
                  <select
                    value={gradeLevel}
                    onChange={(e) => setGradeLevel(e.target.value as GradeLevel)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  >
                    {GRADE_OPTIONS.map((g) => (
                      <option key={g.value} value={g.value}>
                        {g.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Стаж (лет)
                  </span>
                  <input
                    type="number"
                    min={0}
                    max={60}
                    value={experienceYears}
                    onChange={(e) => setExperienceYears(Number(e.target.value))}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <label className="space-y-1 sm:col-span-2">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    URL фото
                  </span>
                  <input
                    required
                    value={photoUrl}
                    onChange={(e) => setPhotoUrl(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                  />
                  <div className="flex flex-wrap gap-1 pt-1">
                    {PHOTO_PRESETS.slice(0, 4).map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        onClick={() => setPhotoUrl(preset)}
                        className="px-2 py-0.5 text-[10px] font-mono border border-white/10 text-[#9A968E] hover:text-[#C9A96E] cursor-pointer"
                      >
                        {preset.replace("/images/barber-", "").replace(".jpg", "")}
                      </button>
                    ))}
                  </div>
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
                  Биография / описание
                </span>
                <textarea
                  required
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  className="w-full p-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                />
              </label>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Цитата подхода
                  </span>
                  <input
                    required
                    value={approachQuote}
                    onChange={(e) => setApproachQuote(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Специализации (через запятую)
                  </span>
                  <input
                    value={specialtiesText}
                    onChange={(e) => setSpecialtiesText(e.target.value)}
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                  />
                </label>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 border-t border-white/[0.08] pt-4">
                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                    Telegram Chat ID мастера
                  </span>
                  <input
                    value={telegramChatId}
                    onChange={(e) => setTelegramChatId(e.target.value)}
                    placeholder="например: 123456789"
                    className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] font-mono"
                  />
                </label>
                <label className="flex items-center gap-2 pt-6 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isActive}
                    onChange={(e) => setIsActive(e.target.checked)}
                    className="accent-[#C9A96E] w-4 h-4"
                  />
                  <span className="text-sm text-[#F3EFE6]">
                    Мастер активен и доступен для записи
                  </span>
                </label>
              </div>

              {/* Account section */}
              <div className="border-t border-white/[0.08] pt-4 space-y-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                  УЧЁТНАЯ ЗАПИСЬ ЛК МАСТЕРА (/barber)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <label className="block space-y-1">
                    <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                      Email для входа
                    </span>
                    <input
                      type="email"
                      value={accountEmail}
                      onChange={(e) => setAccountEmail(e.target.value)}
                      placeholder="master@krombarber.uz"
                      className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                      {editing?.user
                        ? "Новый пароль (оставьте пустым, чтобы не менять)"
                        : "Пароль (мин. 6 символов)"}
                    </span>
                    <input
                      type="password"
                      value={accountPassword}
                      onChange={(e) => setAccountPassword(e.target.value)}
                      placeholder="••••••"
                      className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6]"
                    />
                  </label>
                </div>
              </div>

              {/* Services checkboxes */}
              <div className="border-t border-white/[0.08] pt-4 space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                  УСЛУГИ МАСТЕРА ({serviceIds.length})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-40 overflow-y-auto p-3 bg-[#18181C] border border-white/[0.08]">
                  {services.map((s) => (
                    <label
                      key={s.id}
                      className="flex items-center gap-2 text-xs text-[#F3EFE6] cursor-pointer"
                    >
                      <input
                        type="checkbox"
                        checked={serviceIds.includes(s.id)}
                        onChange={() => toggleService(s.id)}
                        className="accent-[#C9A96E]"
                      />
                      <span className="truncate">{s.name}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Portfolio editor */}
              <div className="border-t border-white/[0.08] pt-4 space-y-3">
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                  ПОРТФОЛИО ({portfolio.length})
                </div>

                <div className="space-y-2">
                  {portfolio.map((item, idx) => (
                    <div
                      key={`${item.imageUrl}-${idx}`}
                      className="flex items-center gap-3 p-2 bg-[#18181C] border border-white/[0.08]"
                    >
                      <div className="relative w-12 h-12 shrink-0 overflow-hidden bg-black">
                        <Image
                          src={item.imageUrl}
                          alt={item.caption}
                          fill
                          className="object-cover"
                          sizes="48px"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-xs text-[#F3EFE6] truncate">
                          {item.caption}
                        </div>
                        <div className="font-mono text-[10px] text-[#9A968E] truncate">
                          {item.category} · {item.imageUrl}
                        </div>
                      </div>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => movePortfolioItem(idx, -1)}
                          className="p-1 text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => movePortfolioItem(idx, 1)}
                          className="p-1 text-[#9A968E] hover:text-[#F3EFE6] cursor-pointer"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setPortfolio((prev) => prev.filter((_, i) => i !== idx))
                          }
                          className="p-1 text-[#9A968E] hover:text-red-300 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2">
                  <input
                    value={newImgUrl}
                    onChange={(e) => setNewImgUrl(e.target.value)}
                    placeholder="/images/work-classic.jpg"
                    className="sm:col-span-4 h-9 px-2.5 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6] font-mono"
                  />
                  <input
                    value={newImgCaption}
                    onChange={(e) => setNewImgCaption(e.target.value)}
                    placeholder="Подпись к работе"
                    className="sm:col-span-4 h-9 px-2.5 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6]"
                  />
                  <input
                    value={newImgCategory}
                    onChange={(e) => setNewImgCategory(e.target.value)}
                    placeholder="Категория"
                    className="sm:col-span-2 h-9 px-2.5 bg-[#18181C] border border-white/[0.11] text-xs text-[#F3EFE6]"
                  />
                  <button
                    type="button"
                    onClick={addPortfolioItem}
                    className="sm:col-span-2 h-9 border border-[#C9A96E]/50 text-[#C9A96E] hover:bg-[#C9A96E]/15 font-mono text-[10px] uppercase cursor-pointer"
                  >
                    + Фото
                  </button>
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
