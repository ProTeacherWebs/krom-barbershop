"use client";

import { useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Clock } from "lucide-react";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { SERVICE_CATEGORIES, SERVICES } from "@/data/mock-data";
import { cn, formatDuration, formatPrice } from "@/lib/utils";
import type { ServiceCategory, ServiceItem } from "@/types/barbershop";

interface ServicesPreviewSectionProps {
  services?: ServiceItem[];
}

export function ServicesPreviewSection({
  services = SERVICES,
}: ServicesPreviewSectionProps) {
  const [activeCategory, setActiveCategory] =
    useState<ServiceCategory>("haircuts");

  const filtered = services.filter((s) => s.category === activeCategory);

  return (
    <section
      id="services-preview"
      className="relative py-24 sm:py-32 bg-[#0C0C0F] border-t border-white/[0.08]"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          index="02"
          eyebrow="Услуги и цены"
          title={
            <>
              Прейскурант <em className="text-[#C9A96E] font-light">ритуалов</em>
            </>
          }
          description="Прозрачная стоимость и честный тайминг. Выберите услугу, чтобы сразу перейти к свободным окнам мастеров."
          action={
            <Link
              href="/services"
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#C9A96E] hover:text-[#E0C794] transition-colors"
            >
              <span>Весь каталог (12)</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          }
        />

        {/* Вкладки категорий с layoutId */}
        <div
          role="tablist"
          aria-label="Категории услуг"
          className="flex flex-wrap gap-2 sm:gap-3 mb-10"
        >
          {SERVICE_CATEGORIES.map((cat) => {
            const isActive = cat.id === activeCategory;
            return (
              <button
                key={cat.id}
                role="tab"
                aria-selected={isActive}
                type="button"
                onClick={() => setActiveCategory(cat.id)}
                className={cn(
                  "relative px-5 py-3 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors border",
                  isActive
                    ? "text-[#09090B] border-[#C9A96E]"
                    : "text-[#F3EFE6]/75 border-white/[0.12] hover:border-white/30 hover:text-[#F3EFE6]"
                )}
              >
                {isActive ? (
                  <motion.span
                    layoutId="service-tab-bg"
                    transition={{ type: "spring", stiffness: 360, damping: 32 }}
                    className="absolute inset-0 bg-[#C9A96E]"
                  />
                ) : null}
                <span className="relative z-10 inline-flex items-center gap-2">
                  <span className={isActive ? "text-[#09090B]/70" : "text-[#C9A96E]"}>
                    {cat.index}
                  </span>
                  <span>{cat.label}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* Редакционный ledger услуг */}
        <div className="border-t border-white/[0.12]">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeCategory}
              initial={{ opacity: 0, y: 14 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
              className="divide-y divide-white/[0.1]"
            >
              {filtered.map((service, idx) => (
                <Link
                  key={service.id}
                  href={`/booking?service=${service.slug}`}
                  data-cursor="BOOK"
                  className="group grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-center py-7 sm:py-8 px-2 sm:px-4 -mx-2 sm:-mx-4 transition-colors hover:bg-white/[0.028]"
                >
                  <div className="md:col-span-1 font-mono text-xs text-[#9A968E] group-hover:text-[#C9A96E] transition-colors">
                    0{idx + 1}
                  </div>

                  <div className="md:col-span-6 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-3">
                      <h3 className="font-serif text-2xl sm:text-3xl font-normal text-[#F3EFE6] group-hover:text-[#C9A96E] transition-colors">
                        {service.name}
                      </h3>
                      {service.isPopular ? (
                        <span className="border border-[#C9A96E]/40 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-[#C9A96E]">
                          Хит
                        </span>
                      ) : null}
                    </div>
                    <p className="text-sm text-[#9A968E] leading-relaxed max-w-xl">
                      {service.description}
                    </p>
                  </div>

                  <div className="md:col-span-2 flex items-center gap-2 font-mono text-xs text-[#9A968E]">
                    <Clock className="w-3.5 h-3.5 text-[#C9A96E]/70" />
                    <span>{formatDuration(service.durationMin)}</span>
                  </div>

                  <div className="md:col-span-3 flex items-center justify-between md:justify-end gap-5">
                    <span className="font-mono text-lg sm:text-xl text-[#F3EFE6] tabular-nums">
                      {formatPrice(service.priceUzs)}
                    </span>
                    <span className="inline-flex h-10 w-10 items-center justify-center border border-white/15 text-[#F3EFE6] transition-all duration-300 group-hover:border-[#C9A96E] group-hover:bg-[#C9A96E] group-hover:text-[#09090B]">
                      <ArrowUpRight className="w-4 h-4" />
                    </span>
                  </div>
                </Link>
              ))}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
