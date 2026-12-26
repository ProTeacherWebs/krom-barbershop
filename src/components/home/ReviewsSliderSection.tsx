"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowLeft, ArrowRight, ArrowUpRight, Star } from "lucide-react";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CLUB_INFO, REVIEWS } from "@/data/mock-data";
import type { ReviewItem } from "@/types/barbershop";

interface ReviewsSliderSectionProps {
  reviews?: ReviewItem[];
}

export function ReviewsSliderSection({
  reviews = REVIEWS,
}: ReviewsSliderSectionProps) {
  const [index, setIndex] = useState(0);
  const safeReviews = reviews.length > 0 ? reviews : REVIEWS;
  const current = safeReviews[index % safeReviews.length];

  const handlePrev = () => {
    setIndex((prev) => (prev - 1 + safeReviews.length) % safeReviews.length);
  };

  const handleNext = () => {
    setIndex((prev) => (prev + 1) % safeReviews.length);
  };

  return (
    <section
      id="reviews"
      className="relative py-24 sm:py-32 bg-[#09090B] border-t border-white/[0.06]"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          index="05"
          eyebrow="Отзывы гостей"
          title={
            <>
              Рейтинг <em className="text-[#C9A96E] font-light">{CLUB_INFO.rating}</em> по живым визитам
            </>
          }
          description={`Все ${CLUB_INFO.reviewsTotal} отзыва подтверждены завершённой записью через сайт или Telegram-бота после визита.`}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-end">
          {/* Основная цитата */}
          <div className="lg:col-span-9 min-h-[260px] sm:min-h-[240px] flex flex-col justify-between">
            <AnimatePresence mode="wait">
              <motion.div
                key={current.id}
                initial={{ opacity: 0, y: 18 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -14 }}
                transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
                className="space-y-8"
              >
                <div className="flex items-center gap-1.5">
                  {Array.from({ length: current.rating }).map((_, i) => (
                    <Star
                      key={i}
                      className="w-4 h-4 fill-[#C9A96E] text-[#C9A96E]"
                    />
                  ))}
                  <span className="ml-3 font-mono text-[11px] uppercase tracking-[0.18em] text-[#9A968E]">
                    {current.serviceName}
                  </span>
                </div>

                <blockquote className="font-serif text-2xl sm:text-4xl lg:text-[42px] leading-[1.22] font-normal text-[#F3EFE6]">
                  «{current.comment}»
                </blockquote>

                <div className="flex flex-wrap items-center gap-6 pt-2">
                  <div>
                    <div className="text-sm font-medium text-[#F3EFE6]">
                      {current.authorName}
                    </div>
                    <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                      {current.dateLabel}
                    </div>
                  </div>
                  <span className="h-6 w-px bg-white/15" />
                  <Link
                    href={`/barbers/${current.barberSlug}`}
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#C9A96E] hover:text-[#E0C794] transition-colors"
                  >
                    <span>Мастер: {current.barberName}</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </motion.div>
            </AnimatePresence>
          </div>

          {/* Навигация слайдера */}
          <div className="lg:col-span-3 flex flex-col items-start lg:items-end gap-6">
            <div className="font-mono text-sm tracking-[0.2em] text-[#F3EFE6]">
              <span className="text-[#C9A96E]">
                {String(index + 1).padStart(2, "0")}
              </span>
              <span className="text-white/25 mx-2">/</span>
              <span className="text-[#9A968E]">
                {String(safeReviews.length).padStart(2, "0")}
              </span>
            </div>

            <div className="w-full max-w-[200px] h-px bg-white/15 overflow-hidden">
              <motion.div
                className="h-full bg-[#C9A96E]"
                animate={{
                  width: `${((index + 1) / safeReviews.length) * 100}%`,
                }}
                transition={{ duration: 0.35 }}
              />
            </div>

            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Предыдущий отзыв"
                className="flex h-12 w-12 items-center justify-center border border-white/15 text-[#F3EFE6] hover:border-[#C9A96E] hover:text-[#C9A96E] transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={handleNext}
                aria-label="Следующий отзыв"
                className="flex h-12 w-12 items-center justify-center border border-white/15 text-[#F3EFE6] hover:border-[#C9A96E] hover:text-[#C9A96E] transition-colors"
              >
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
