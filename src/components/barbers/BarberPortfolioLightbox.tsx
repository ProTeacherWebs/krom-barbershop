"use client";

import { useCallback, useEffect, useState } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, Expand, X } from "lucide-react";
import type { PortfolioItem } from "@/types/barbershop";

interface BarberPortfolioLightboxProps {
  barberName: string;
  items: PortfolioItem[];
}

export function BarberPortfolioLightbox({
  barberName,
  items,
}: BarberPortfolioLightboxProps) {
  const [activeSlide, setActiveSlide] = useState(0);
  const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);

  const count = items.length;

  const prevSlide = useCallback(() => {
    setActiveSlide((p) => (p - 1 + count) % count);
  }, [count]);

  const nextSlide = useCallback(() => {
    setActiveSlide((p) => (p + 1) % count);
  }, [count]);

  const prevLightbox = useCallback(() => {
    setLightboxIndex((p) => (p === null ? null : (p - 1 + count) % count));
  }, [count]);

  const nextLightbox = useCallback(() => {
    setLightboxIndex((p) => (p === null ? null : (p + 1) % count));
  }, [count]);

  useEffect(() => {
    if (lightboxIndex === null) return;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setLightboxIndex(null);
      if (e.key === "ArrowLeft") prevLightbox();
      if (e.key === "ArrowRight") nextLightbox();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [lightboxIndex, prevLightbox, nextLightbox]);

  if (count === 0) return null;
  const current = items[activeSlide];

  return (
    <div className="space-y-6">
      {/* Основной интерактивный слайдер */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-8">
          <div className="group relative aspect-[4/3] sm:aspect-[16/11] w-full overflow-hidden border border-white/[0.12] bg-[#111114]">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0.25, scale: 1.03 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0.25 }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="relative h-full w-full"
              >
                <Image
                  src={current.imageUrl}
                  alt={current.caption}
                  fill
                  sizes="(max-width: 1024px) 100vw, 820px"
                  className="object-cover"
                />
              </motion.div>
            </AnimatePresence>

            <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/75 via-transparent to-transparent pointer-events-none" />

            <button
              type="button"
              onClick={() => setLightboxIndex(activeSlide)}
              aria-label="Открыть фото во весь экран"
              data-cursor="VIEW"
              className="absolute top-4 right-4 inline-flex items-center gap-2 border border-white/25 bg-[#09090B]/75 backdrop-blur-md px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F3EFE6] hover:border-[#C9A96E] hover:text-[#C9A96E] transition-colors"
            >
              <Expand className="w-3.5 h-3.5" />
              <span>Увеличить</span>
            </button>

            <div className="absolute bottom-4 left-4 right-4 flex flex-wrap items-end justify-between gap-4">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E] mb-1">
                  {current.category} · {String(activeSlide + 1).padStart(2, "0")} /{" "}
                  {String(count).padStart(2, "0")}
                </div>
                <p className="font-serif text-xl sm:text-2xl text-[#F3EFE6]">
                  {current.caption}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={prevSlide}
                  aria-label="Предыдущая работа"
                  className="flex h-10 w-10 items-center justify-center border border-white/20 bg-[#09090B]/75 text-[#F3EFE6] hover:border-[#C9A96E] hover:text-[#C9A96E] transition-colors"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={nextSlide}
                  aria-label="Следующая работа"
                  className="flex h-10 w-10 items-center justify-center border border-white/20 bg-[#09090B]/75 text-[#F3EFE6] hover:border-[#C9A96E] hover:text-[#C9A96E] transition-colors"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Вертикальная сетка миниатюр */}
        <div className="lg:col-span-4 grid grid-cols-2 gap-3.5 content-start">
          {items.map((item, idx) => {
            const isActive = idx === activeSlide;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setActiveSlide(idx)}
                className={`group relative aspect-[4/5] overflow-hidden border text-left transition-all ${
                  isActive
                    ? "border-[#C9A96E]"
                    : "border-white/[0.1] opacity-70 hover:opacity-100 hover:border-white/35"
                }`}
              >
                <Image
                  src={item.imageUrl}
                  alt={item.caption}
                  fill
                  sizes="(max-width: 1024px) 50vw, 220px"
                  className="object-cover transition-transform duration-500 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/80 via-transparent to-transparent" />
                <span className="absolute bottom-2.5 left-2.5 font-mono text-[9px] uppercase tracking-[0.16em] text-[#F3EFE6]">
                  {item.category}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Полноэкранный Lightbox */}
      <AnimatePresence>
        {lightboxIndex !== null ? (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-[90] bg-[#09090B]/96 backdrop-blur-xl flex flex-col justify-between p-5 sm:p-8"
            role="dialog"
            aria-modal="true"
            aria-label={`Портфолио — ${barberName}`}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9A968E]">
                {barberName} ·{" "}
                <span className="text-[#C9A96E]">
                  {String(lightboxIndex + 1).padStart(2, "0")} /{" "}
                  {String(count).padStart(2, "0")}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLightboxIndex(null)}
                aria-label="Закрыть просмотр"
                className="flex h-11 w-11 items-center justify-center border border-white/20 text-[#F3EFE6] hover:border-[#C9A96E] hover:text-[#C9A96E] transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="relative flex-1 my-6 flex items-center justify-center min-h-0">
              <div className="relative h-full w-full max-w-5xl max-h-[76vh]">
                <Image
                  src={items[lightboxIndex].imageUrl}
                  alt={items[lightboxIndex].caption}
                  fill
                  sizes="90vw"
                  className="object-contain"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-5">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                  {items[lightboxIndex].category}
                </div>
                <p className="font-serif text-xl text-[#F3EFE6]">
                  {items[lightboxIndex].caption}
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  onClick={prevLightbox}
                  aria-label="Предыдущее фото"
                  className="flex h-11 w-11 items-center justify-center border border-white/20 text-[#F3EFE6] hover:border-[#C9A96E]"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={nextLightbox}
                  aria-label="Следующее фото"
                  className="flex h-11 w-11 items-center justify-center border border-white/20 text-[#F3EFE6] hover:border-[#C9A96E]"
                >
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}
