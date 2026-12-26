"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUpRight, Clock, Star } from "lucide-react";
import { BARBERS } from "@/data/mock-data";
import { cn, formatYears } from "@/lib/utils";
import type { BarberProfile } from "@/types/barbershop";

const GRADE_FILTERS: Array<{
  id: BarberProfile["gradeLevel"] | "all";
  label: string;
}> = [
  { id: "all", label: "Все мастера" },
  { id: "brand", label: "Бренд-барбер" },
  { id: "top", label: "Топ-барбер" },
  { id: "senior", label: "Старший барбер" },
  { id: "master", label: "Барбер" },
];

interface BarbersDirectoryProps {
  barbers?: BarberProfile[];
}

export function BarbersDirectory({ barbers = BARBERS }: BarbersDirectoryProps) {
  const [grade, setGrade] = useState<BarberProfile["gradeLevel"] | "all">("all");
  const gridRef = useRef<HTMLDivElement>(null);

  const filtered = barbers.filter(
    (b) => b.isActive && (grade === "all" || b.gradeLevel === grade)
  );

  useEffect(() => {
    const grid = gridRef.current;
    if (!grid) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) return;

    gsap.registerPlugin(ScrollTrigger);

    const ctx = gsap.context(() => {
      const cards = gsap.utils.toArray<HTMLElement>("[data-dir-card]");
      cards.forEach((card, idx) => {
        gsap.fromTo(
          card,
          { y: 48, opacity: 0, scale: 0.97 },
          {
            y: 0,
            opacity: 1,
            scale: 1,
            duration: 0.85,
            delay: (idx % 2) * 0.08,
            ease: "power3.out",
            clearProps: "transform",
            scrollTrigger: {
              trigger: card,
              start: "top 88%",
              once: true,
            },
          }
        );

        const img = card.querySelector<HTMLElement>("[data-dir-parallax]");
        if (img) {
          gsap.fromTo(
            img,
            { yPercent: -5 },
            {
              yPercent: 5,
              ease: "none",
              scrollTrigger: {
                trigger: card,
                start: "top bottom",
                end: "bottom top",
                scrub: true,
              },
            }
          );
        }
      });
    }, grid);

    ScrollTrigger.refresh();
    return () => ctx.revert();
  }, [grade, filtered.length]);

  return (
    <div className="space-y-12">
      <div className="flex flex-wrap gap-2 pb-8 border-b border-white/[0.1]">
        {GRADE_FILTERS.map((f) => {
          const active = grade === f.id;
          return (
            <button
              key={f.id}
              type="button"
              onClick={() => setGrade(f.id)}
              className={cn(
                "px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] border transition-colors",
                active
                  ? "bg-[#C9A96E] border-[#C9A96E] text-[#09090B]"
                  : "border-white/15 text-[#F3EFE6]/75 hover:border-white/35"
              )}
            >
              {f.label}
            </button>
          );
        })}
      </div>

      <div
        ref={gridRef}
        className="grid grid-cols-1 md:grid-cols-2 gap-8 lg:gap-10"
      >
        {filtered.map((barber, idx) => (
          <article
            key={barber.id}
            data-dir-card
            className="group grid grid-cols-1 sm:grid-cols-12 border border-white/[0.1] bg-[#0F0F12] overflow-hidden transition-colors hover:border-[#C9A96E]/45 will-change-transform"
          >
            <Link
              href={`/barbers/${barber.slug}`}
              data-cursor="VIEW"
              className="sm:col-span-5 relative aspect-[3/4] sm:aspect-auto sm:min-h-[360px] overflow-hidden bg-[#141418] block"
            >
              <div
                data-dir-parallax
                className="relative h-full w-full scale-110 will-change-transform"
              >
                <Image
                  src={barber.photoUrl}
                  alt={`${barber.name} — ${barber.grade}`}
                  fill
                  sizes="(max-width: 768px) 100vw, 280px"
                  className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                />
              </div>
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/70 via-transparent to-transparent pointer-events-none" />
              <span className="absolute top-3.5 left-3.5 bg-[#09090B]/80 backdrop-blur-md border border-white/15 px-2.5 py-1 font-mono text-[10px] text-[#F3EFE6]">
                {String(idx + 1).padStart(2, "0")}
              </span>
            </Link>

            <div className="sm:col-span-7 p-6 sm:p-7 flex flex-col justify-between gap-6">
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E]">
                    {barber.grade}
                  </span>
                  <span className="inline-flex items-center gap-1 font-mono text-xs text-[#F3EFE6]">
                    <Star className="w-3.5 h-3.5 fill-[#C9A96E] text-[#C9A96E]" />
                    {barber.ratingAvg.toFixed(2)}
                    <span className="text-[#9A968E]">({barber.reviewsCount})</span>
                  </span>
                </div>

                <div>
                  <Link href={`/barbers/${barber.slug}`}>
                    <h2 className="font-serif text-3xl text-[#F3EFE6] group-hover:text-[#C9A96E] transition-colors">
                      {barber.name}
                    </h2>
                  </Link>
                  <p className="font-mono text-[11px] text-[#9A968E] mt-1">
                    Стаж {formatYears(barber.experienceYears)}
                  </p>
                </div>

                <p className="text-sm text-[#9A968E] leading-relaxed line-clamp-3">
                  {barber.bio}
                </p>

                <div className="flex flex-wrap gap-1.5">
                  {barber.specialties.slice(0, 3).map((tag) => (
                    <span
                      key={tag}
                      className="border border-white/10 bg-white/[0.02] px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.12em] text-[#F3EFE6]/75"
                    >
                      {tag}
                    </span>
                  ))}
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-white/[0.08]">
                <div className="flex items-center justify-between text-xs font-mono">
                  <span className="inline-flex items-center gap-1.5 text-[#9A968E]">
                    <Clock className="w-3.5 h-3.5 text-[#C9A96E]" />
                    Ближайший слот
                  </span>
                  <span className="text-[#C9A96E]">{barber.nextSlotLabel}</span>
                </div>

                <div className="flex items-center gap-3">
                  <Link
                    href={`/barbers/${barber.slug}`}
                    className="flex-1 inline-flex items-center justify-center border border-white/15 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F3EFE6] hover:border-[#F3EFE6]/50 transition-colors"
                  >
                    Подробнее
                  </Link>
                  <Link
                    href={`/booking?barber=${barber.slug}`}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#C9A96E] py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#09090B] hover:bg-[#E0C794] transition-colors"
                  >
                    <span>Записаться</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  );
}
