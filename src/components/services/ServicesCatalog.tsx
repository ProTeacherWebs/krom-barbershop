"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Clock, Search } from "lucide-react";
import { SERVICE_CATEGORIES, SERVICES } from "@/data/mock-data";
import { cn, formatDuration, formatPrice } from "@/lib/utils";
import type { ServiceCategory, ServiceItem } from "@/types/barbershop";

interface ServicesCatalogProps {
  services?: ServiceItem[];
}

export function ServicesCatalog({ services = SERVICES }: ServicesCatalogProps) {
  const [selectedCategory, setSelectedCategory] = useState<
    ServiceCategory | "all"
  >("all");
  const [query, setQuery] = useState("");

  const visibleCategories = useMemo(() => {
    const q = query.trim().toLowerCase();
    return SERVICE_CATEGORIES.filter(
      (cat) => selectedCategory === "all" || cat.id === selectedCategory
    )
      .map((cat) => ({
        ...cat,
        items: services.filter(
          (s) =>
            s.category === cat.id &&
            (!q ||
              s.name.toLowerCase().includes(q) ||
              s.description.toLowerCase().includes(q))
        ),
      }))
      .filter((group) => group.items.length > 0);
  }, [selectedCategory, query, services]);

  const totalCount = visibleCategories.reduce(
    (sum, g) => sum + g.items.length,
    0
  );

  return (
    <div className="space-y-12">
      {/* Панель фильтров и поиска */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-5 pb-8 border-b border-white/[0.1]">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setSelectedCategory("all")}
            className={cn(
              "px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] border transition-colors",
              selectedCategory === "all"
                ? "bg-[#C9A96E] border-[#C9A96E] text-[#09090B]"
                : "border-white/15 text-[#F3EFE6]/75 hover:border-white/35"
            )}
          >
            Все ({services.length})
          </button>
          {SERVICE_CATEGORIES.map((cat) => {
            const count = services.filter((s) => s.category === cat.id).length;
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedCategory(cat.id)}
                className={cn(
                  "px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] border transition-colors",
                  active
                    ? "bg-[#C9A96E] border-[#C9A96E] text-[#09090B]"
                    : "border-white/15 text-[#F3EFE6]/75 hover:border-white/35"
                )}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        <label className="relative w-full lg:w-72">
          <span className="sr-only">Поиск услуги</span>
          <Search className="w-4 h-4 text-[#9A968E] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Поиск по услугам..."
            className="w-full bg-[#111114] border border-white/15 pl-10 pr-4 py-2.5 text-sm text-[#F3EFE6] placeholder:text-[#9A968E] focus:border-[#C9A96E] outline-none"
          />
        </label>
      </div>

      {/* Сгруппированный список */}
      <AnimatePresence mode="wait">
        {totalCount === 0 ? (
          <motion.div
            key="empty"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="border border-white/10 bg-[#111114] p-12 text-center space-y-4"
          >
            <p className="font-serif text-2xl text-[#F3EFE6]">
              Ничего не найдено по запросу «{query}»
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setSelectedCategory("all");
              }}
              className="font-mono text-xs uppercase tracking-[0.18em] text-[#C9A96E] hover:underline"
            >
              Сбросить фильтры
            </button>
          </motion.div>
        ) : (
          <motion.div
            key={`${selectedCategory}-${query}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.25 }}
            className="space-y-16"
          >
            {visibleCategories.map((group) => (
              <section key={group.id} className="space-y-6">
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-end">
                  <div className="lg:col-span-6">
                    <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
                      {group.index} / КАТЕГОРИЯ
                    </div>
                    <h2 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
                      {group.label}
                    </h2>
                  </div>
                  <p className="lg:col-span-6 text-sm text-[#9A968E] lg:text-right max-w-lg lg:ml-auto">
                    {group.description}
                  </p>
                </div>

                <div className="border-t border-white/[0.12] divide-y divide-white/[0.09]">
                  {group.items.map((service) => (
                    <div
                      key={service.id}
                      className="group grid grid-cols-1 md:grid-cols-12 gap-4 md:gap-6 items-center py-7 hover:bg-white/[0.025] px-3 -mx-3 transition-colors"
                    >
                      <div className="md:col-span-6 space-y-1.5">
                        <div className="flex flex-wrap items-center gap-3">
                          <h3 className="font-serif text-2xl sm:text-[28px] text-[#F3EFE6] group-hover:text-[#C9A96E] transition-colors">
                            {service.name}
                          </h3>
                          {service.isPopular ? (
                            <span className="border border-[#C9A96E]/45 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.18em] text-[#C9A96E]">
                              Популярно
                            </span>
                          ) : null}
                        </div>
                        <p className="text-sm text-[#9A968E] leading-relaxed">
                          {service.description}
                        </p>
                      </div>

                      <div className="md:col-span-2 flex items-center gap-2 font-mono text-xs text-[#9A968E]">
                        <Clock className="w-3.5 h-3.5 text-[#C9A96E]/80" />
                        <span>{formatDuration(service.durationMin)}</span>
                      </div>

                      <div className="md:col-span-2 font-mono text-lg text-[#F3EFE6] tabular-nums md:text-right">
                        {formatPrice(service.priceUzs)}
                      </div>

                      <div className="md:col-span-2 flex md:justify-end">
                        <Link
                          href={`/booking?service=${service.slug}`}
                          className="inline-flex items-center gap-2 border border-[#C9A96E]/55 px-4 py-2.5 font-mono text-[10px] uppercase tracking-[0.18em] text-[#F3EFE6] hover:bg-[#C9A96E] hover:text-[#09090B] transition-colors"
                        >
                          <span>Записаться</span>
                          <ArrowUpRight className="w-3.5 h-3.5" />
                        </Link>
                      </div>
                    </div>
                  ))}
                </div>
              </section>
            ))}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
