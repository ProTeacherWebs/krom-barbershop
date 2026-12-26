"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ArrowUpRight, Clock, Star } from "lucide-react";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { BARBERS } from "@/data/mock-data";
import { cn, formatYears } from "@/lib/utils";
import type { BarberProfile } from "@/types/barbershop";

interface BarbersPreviewSectionProps {
  barbers?: BarberProfile[];
}

export function BarbersPreviewSection({
  barbers = BARBERS,
}: BarbersPreviewSectionProps) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (reduced) return;

    gsap.registerPlugin(ScrollTrigger);
    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-barber-card]",
        { y: 44, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.9,
          stagger: 0.12,
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            start: "top 72%",
            once: true,
          },
        }
      );
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="barbers-preview"
      ref={ref}
      className="relative py-24 sm:py-32 bg-[#09090B] border-t border-white/[0.08]"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          index="03"
          eyebrow="Команда клуба"
          title={
            <>
              Четыре <em className="text-[#C9A96E] font-light">почерка</em>, один стандарт
            </>
          }
          description="У каждого мастера своя специализация, портфолио работ и личное расписание. Выберите того, чья эстетика вам ближе."
          action={
            <Link
              href="/barbers"
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#C9A96E] hover:text-[#E0C794] transition-colors"
            >
              <span>Все мастера</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          }
        />

        {/* Шахматная асимметричная editorial-сетка в духе Recent.design */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-7 items-start">
          {barbers.map((barber, idx) => (
            <article
              key={barber.id}
              data-barber-card
              className={cn(
                "group flex flex-col border border-white/[0.1] bg-[#0F0F12] transition-colors duration-300 hover:border-[#C9A96E]/45",
                idx % 2 === 1 && "lg:mt-12"
              )}
            >
              <Link
                href={`/barbers/${barber.slug}`}
                data-cursor="VIEW"
                className="relative aspect-[3/4] w-full overflow-hidden bg-[#141418] block"
              >
                <Image
                  src={barber.photoUrl}
                  alt={`${barber.name} — ${barber.grade}`}
                  fill
                  sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                  className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/80 via-transparent to-transparent" />

                <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between">
                  <span className="bg-[#09090B]/80 backdrop-blur-md border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F3EFE6]">
                    0{idx + 1}
                  </span>
                  <span className="inline-flex items-center gap-1 bg-[#09090B]/80 backdrop-blur-md border border-white/15 px-2.5 py-1 font-mono text-[10px] text-[#F3EFE6]">
                    <Star className="w-3 h-3 fill-[#C9A96E] text-[#C9A96E]" />
                    {barber.ratingAvg.toFixed(2)}
                  </span>
                </div>

                <div className="absolute bottom-3.5 left-3.5 right-3.5 flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.15em] text-[#C9A96E]">
                  <Clock className="w-3 h-3" />
                  <span>{barber.nextSlotLabel}</span>
                </div>
              </Link>

              <div className="p-5 flex-1 flex flex-col justify-between gap-5">
                <div className="space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                    {barber.grade} · {formatYears(barber.experienceYears)}
                  </p>
                  <Link href={`/barbers/${barber.slug}`}>
                    <h3 className="font-serif text-2xl text-[#F3EFE6] group-hover:text-[#C9A96E] transition-colors">
                      {barber.name}
                    </h3>
                  </Link>
                </div>

                <div className="flex items-center gap-2.5 pt-3 border-t border-white/[0.08]">
                  <Link
                    href={`/barbers/${barber.slug}`}
                    className="flex-1 text-center border border-white/15 py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F3EFE6]/85 hover:border-[#F3EFE6]/45 hover:text-[#F3EFE6] transition-colors"
                  >
                    Профиль
                  </Link>
                  <Link
                    href={`/booking?barber=${barber.slug}`}
                    className="flex-1 text-center bg-[#C9A96E] py-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-[#09090B] hover:bg-[#E0C794] transition-colors"
                  >
                    Запись
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
