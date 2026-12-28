"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  Plus,
  RefreshCw,
  Save,
  Trash2,
  Upload,
  X,
} from "lucide-react";

interface PortfolioItem {
  imageUrl: string;
  caption: string;
  category: string;
  sortOrder: number;
}

interface BarberProfileData {
  id: string;
  slug: string;
  name: string;
  grade: string;
  bio: string;
  approachQuote: string;
  specialties: string[];
  photoUrl: string;
  portfolio: PortfolioItem[];
}

export function BarberProfileEditor() {
  const [profile, setProfile] = useState<BarberProfileData | null>(null);
  const [bio, setBio] = useState("");
  const [approachQuote, setApproachQuote] = useState("");
  const [specialtiesText, setSpecialtiesText] = useState("");
  const [portfolio, setPortfolio] = useState<PortfolioItem[]>([]);

  const [newUrl, setNewUrl] = useState("");
  const [newCaption, setNewCaption] = useState("");
  const [newCategory, setNewCategory] = useState("Стрижка");
  const [uploading, setUploading] = useState(false);

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const loadProfile = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/barber/profile", { cache: "no-store" });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить профиль");
        return;
      }
      const b: BarberProfileData = data.barber;
      setProfile(b);
      setBio(b.bio);
      setApproachQuote(b.approachQuote);
      setSpecialtiesText(b.specialties.join(", "));
      setPortfolio(
        b.portfolio.map((p, idx) => ({
          imageUrl: p.imageUrl,
          caption: p.caption,
          category: p.category,
          sortOrder: idx,
        }))
      );
    } catch {
      setError("Ошибка сети при загрузке профиля");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadProfile();
  }, [loadProfile]);

  async function handleFileUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await fetch("/api/barber/portfolio/upload", {
        method: "POST",
        body: formData,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось загрузить изображение");
        return;
      }
      setPortfolio((prev) => [
        ...prev,
        {
          imageUrl: data.imageUrl,
          caption: newCaption.trim() || "Новая работа",
          category: newCategory.trim() || "Стрижка",
          sortOrder: prev.length,
        },
      ]);
      setNewCaption("");
      setNotice("Фото загружено. Нажмите «Сохранить изменения», чтобы опубликовать на сайте.");
    } catch {
      setError("Ошибка сети при загрузке файла");
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  }

  function addByUrl() {
    if (!newUrl.trim() || !newCaption.trim()) {
      setError("Укажите URL изображения и подпись к работе");
      return;
    }
    setError(null);
    setPortfolio((prev) => [
      ...prev,
      {
        imageUrl: newUrl.trim(),
        caption: newCaption.trim(),
        category: newCategory.trim() || "Работа",
        sortOrder: prev.length,
      },
    ]);
    setNewUrl("");
    setNewCaption("");
  }

  function moveItem(index: number, delta: -1 | 1) {
    const target = index + delta;
    if (target < 0 || target >= portfolio.length) return;
    setPortfolio((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(index, 1);
      copy.splice(target, 0, item);
      return copy.map((p, idx) => ({ ...p, sortOrder: idx }));
    });
  }

  async function handleSave() {
    setSaving(true);
    setError(null);
    setNotice(null);
    try {
      const res = await fetch("/api/barber/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          bio,
          approachQuote,
          specialties: specialtiesText
            .split(",")
            .map((s) => s.trim())
            .filter(Boolean),
          portfolio: portfolio.map((p, idx) => ({
            imageUrl: p.imageUrl,
            caption: p.caption,
            category: p.category,
            sortOrder: idx,
          })),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось сохранить изменения");
        return;
      }
      setNotice("Профиль и портфолио сохранены и обновлены на вашей странице");
      await loadProfile();
    } catch {
      setError("Ошибка сети при сохранении");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-white/[0.11] pb-6">
        <div>
          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
            04 / ВИТРИНА МАСТЕРА
          </div>
          <h1 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
            Профиль и портфолио
          </h1>
          <p className="text-sm text-[#9A968E] mt-1">
            Изменения сразу отображаются в слайдере на вашей публичной странице.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {profile?.slug ? (
            <Link
              href={`/barbers/${profile.slug}`}
              target="_blank"
              className="px-3.5 py-2.5 border border-white/[0.14] text-[#F3EFE6] hover:border-[#C9A96E] inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em]"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              <span>Открыть на сайте</span>
            </Link>
          ) : null}

          <button
            type="button"
            disabled={saving || loading}
            onClick={handleSave}
            className="px-4 py-2.5 bg-[#C9A96E] hover:bg-[#E0C794] text-[#09090B] inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em] font-medium cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? "Сохранение..." : "Сохранить изменения"}</span>
          </button>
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
          Загрузка профиля...
        </div>
      ) : (
        <>
          <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6 space-y-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
              О СЕБЕ
            </div>

            <label className="block space-y-1">
              <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                Описание / биография
              </span>
              <textarea
                rows={4}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                className="w-full p-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
              />
            </label>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Цитата подхода к работе
                </span>
                <input
                  value={approachQuote}
                  onChange={(e) => setApproachQuote(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
              </label>

              <label className="block space-y-1">
                <span className="font-mono text-[10px] uppercase text-[#9A968E]">
                  Специализации (через запятую)
                </span>
                <input
                  value={specialtiesText}
                  onChange={(e) => setSpecialtiesText(e.target.value)}
                  className="w-full h-10 px-3 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] focus:border-[#C9A96E] focus:outline-none"
                />
              </label>
            </div>
          </div>

          <div className="bg-[#111114] border border-white/[0.11] p-5 sm:p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  ГАЛЕРЕЯ РАБОТ ({portfolio.length})
                </div>
                <h2 className="font-serif text-2xl text-[#F3EFE6]">
                  Слайдер портфолио
                </h2>
              </div>

              <label className="px-4 py-2 border border-[#C9A96E]/55 bg-[#C9A96E]/10 hover:bg-[#C9A96E]/20 text-[#F3EFE6] inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.16em] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#C9A96E]" />
                <span>{uploading ? "Загрузка..." : "Загрузить фото"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  disabled={uploading}
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
            </div>

            {/* Add by URL or set caption before upload */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 bg-[#18181C] border border-white/[0.08] p-3.5">
              <input
                value={newCaption}
                onChange={(e) => setNewCaption(e.target.value)}
                placeholder="Подпись для нового фото"
                className="sm:col-span-4 h-9 px-3 bg-[#111114] border border-white/[0.11] text-xs text-[#F3EFE6]"
              />
              <input
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                placeholder="Категория (Стрижка, Фейд...)"
                className="sm:col-span-3 h-9 px-3 bg-[#111114] border border-white/[0.11] text-xs text-[#F3EFE6]"
              />
              <input
                value={newUrl}
                onChange={(e) => setNewUrl(e.target.value)}
                placeholder="Или URL: /images/work-classic.jpg"
                className="sm:col-span-3 h-9 px-3 bg-[#111114] border border-white/[0.11] text-xs text-[#F3EFE6] font-mono"
              />
              <button
                type="button"
                onClick={addByUrl}
                className="sm:col-span-2 h-9 border border-[#C9A96E]/45 text-[#C9A96E] hover:bg-[#C9A96E]/15 inline-flex items-center justify-center gap-1 font-mono text-[10px] uppercase cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>По URL</span>
              </button>
            </div>

            {portfolio.length === 0 ? (
              <div className="py-10 text-center text-sm text-[#9A968E] border border-dashed border-white/[0.12]">
                В портфолио пока нет работ. Загрузите фото выше или добавьте по ссылке.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {portfolio.map((item, idx) => (
                  <div
                    key={`${item.imageUrl}-${idx}`}
                    className="flex gap-3 p-3 bg-[#18181C] border border-white/[0.08]"
                  >
                    <div className="relative w-24 h-24 shrink-0 bg-black overflow-hidden border border-white/[0.08]">
                      <Image
                        src={item.imageUrl}
                        alt={item.caption}
                        fill
                        className="object-cover"
                        sizes="96px"
                      />
                    </div>
                    <div className="min-w-0 flex-1 space-y-2">
                      <input
                        value={item.caption}
                        onChange={(e) =>
                          setPortfolio((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, caption: e.target.value } : p
                            )
                          )
                        }
                        className="w-full h-8 px-2.5 bg-[#111114] border border-white/[0.1] text-xs text-[#F3EFE6]"
                      />
                      <input
                        value={item.category}
                        onChange={(e) =>
                          setPortfolio((prev) =>
                            prev.map((p, i) =>
                              i === idx ? { ...p, category: e.target.value } : p
                            )
                          )
                        }
                        className="w-full h-8 px-2.5 bg-[#111114] border border-white/[0.1] text-xs text-[#C9A96E]"
                      />
                      <div className="flex items-center justify-between">
                        <span className="font-mono text-[10px] text-[#9A968E]">
                          #{idx + 1}
                        </span>
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => moveItem(idx, -1)}
                            disabled={idx === 0}
                            className="p-1 border border-white/[0.1] text-[#9A968E] hover:text-[#F3EFE6] disabled:opacity-30 cursor-pointer"
                            title="Выше"
                          >
                            <ArrowUp className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => moveItem(idx, 1)}
                            disabled={idx === portfolio.length - 1}
                            className="p-1 border border-white/[0.1] text-[#9A968E] hover:text-[#F3EFE6] disabled:opacity-30 cursor-pointer"
                            title="Ниже"
                          >
                            <ArrowDown className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPortfolio((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 border border-white/[0.1] text-[#9A968E] hover:text-red-300 cursor-pointer"
                            title="Удалить"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
