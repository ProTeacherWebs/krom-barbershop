"use client";

import { useEffect, useRef, useState } from "react";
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
  const sectionRef = useRef<HTMLElement>(null);
  const trackWrapperRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const [activeIndex, setActiveIndex] = useState(1);

  const count = barbers.length;

  useEffect(() => {
    const section = sectionRef.current;
    const wrapper = trackWrapperRef.current;
    const track = trackRef.current;
    if (!section || !wrapper || !track) return;

    gsap.registerPlugin(ScrollTrigger);
    const mm = gsap.matchMedia();

    // Desktop: горизонтальный pinned ScrollTrigger-трек всех карточек
    mm.add(
      "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
      () => {
        const getDistance = () =>
          Math.max(0, track.scrollWidth - wrapper.clientWidth);

        const tween = gsap.to(track, {
          x: () => -getDistance(),
          ease: "none",
          scrollTrigger: {
            trigger: section,
            start: "top top",
            end: () => `+=${Math.max(getDistance() * 1.1, 600)}`,
            pin: true,
            scrub: 0.75,
            anticipatePin: 1,
            invalidateOnRefresh: true,
            onUpdate: (self) => {
              if (progressBarRef.current) {
                progressBarRef.current.style.transform = `scaleX(${self.progress})`;
              }
              const idx = Math.min(
                count,
                Math.max(1, Math.round(self.progress * (count - 1)) + 1)
              );
              setActiveIndex(idx);
            },
          },
        });

        // Мягкий встречный параллакс внутри портретов при горизонтальном скролле
        const imgs = gsap.utils.toArray<HTMLElement>("[data-barber-parallax]");
        imgs.forEach((img) => {
          gsap.fromTo(
            img,
            { xPercent: -5 },
            {
              xPercent: 5,
              ease: "none",
              scrollTrigger: {
                trigger: section,
                start: "top top",
                end: () => `+=${Math.max(getDistance() * 1.1, 600)}`,
                scrub: true,
              },
            }
          );
        });

        return () => {
          tween.kill();
        };
      }
    );

    // Tablet / Mobile: поочерёдное появление карточек через ScrollTrigger
    mm.add(
      "(max-width: 1023px) and (prefers-reduced-motion: no-preference)",
      () => {
        const cards = gsap.utils.toArray<HTMLElement>("[data-barber-card]");
        cards.forEach((card, i) => {
          gsap.fromTo(
            card,
            { y: 42, opacity: 0, scale: 0.96 },
            {
              y: 0,
              opacity: 1,
              scale: 1,
              duration: 0.8,
              delay: (i % 2) * 0.08,
              ease: "power3.out",
              scrollTrigger: {
                trigger: card,
                start: "top 86%",
                once: true,
              },
            }
          );
        });
      }
    );

    return () => mm.revert();
  }, [count]);

  return (
    <section
      id="barbers-preview"
      ref={sectionRef}
      className="relative py-20 lg:py-0 lg:min-h-screen lg:flex lg:flex-col lg:justify-center bg-[#09090B] border-t border-white/[0.08] overflow-hidden"
    >
      <div className="mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          index="03"
          eyebrow="Команда клуба"
          title={
            <>
              {count === 8 ? "Восемь" : count}{" "}
              <em className="text-[#C9A96E] font-light">почерков</em>, один стандарт
            </>
          }
          description="Листайте вниз — карточка каждого мастера раскрывается в ленте. У каждого своё портфолио и живое расписание."
          action={
            <Link
              href="/barbers"
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#C9A96E] hover:text-[#E0C794] transition-colors"
            >
              <span>Все мастера ({count})</span>
              <ArrowUpRight className="w-3.5 h-3.5" />
            </Link>
          }
          className="mb-8 md:mb-10 pb-6 md:pb-8"
        />
      </div>

      {/* Трек карточек: горизонтальный ScrollTrigger на lg+, сетка с reveal на mobile/tablet */}
      <div
        ref={trackWrapperRef}
        className="w-full overflow-x-clip px-5 sm:px-8 lg:px-12"
      >
        <div
          ref={trackRef}
          className="grid grid-cols-1 sm:grid-cols-2 gap-6 lg:flex lg:flex-nowrap lg:gap-7 lg:w-max lg:pr-24 items-stretch will-change-transform"
        >
          {barbers.map((barber, idx) => (
            <article
              key={barber.id}
              data-barber-card
              className={cn(
                "group flex flex-col border border-white/[0.1] bg-[#0F0F12] transition-colors duration-300 hover:border-[#C9A96E]/50 lg:w-[320px] xl:w-[345px] lg:shrink-0"
              )}
            >
              <Link
                href={`/barbers/${barber.slug}`}
                data-cursor="VIEW"
                className="relative aspect-[3/4] lg:aspect-[4/4.6] w-full overflow-hidden bg-[#141418] block"
              >
                <div
                  data-barber-parallax
                  className="relative h-full w-full lg:scale-110 will-change-transform"
                >
                  <Image
                    src={barber.photoUrl}
                    alt={`${barber.name} — ${barber.grade}`}
                    fill
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 360px"
                    className="object-cover object-top transition-transform duration-700 ease-out group-hover:scale-105"
                  />
                </div>
                <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/85 via-transparent to-transparent pointer-events-none" />

                <div className="absolute top-3.5 left-3.5 right-3.5 flex items-center justify-between">
                  <span className="bg-[#09090B]/80 backdrop-blur-md border border-white/15 px-2.5 py-1 font-mono text-[10px] uppercase tracking-[0.16em] text-[#F3EFE6]">
                    {String(idx + 1).padStart(2, "0")}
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

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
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

      {/* Нижний индикатор прогресса ленты на десктопе */}
      <div className="hidden lg:block mx-auto w-full max-w-[1440px] px-12 mt-8">
        <div className="flex items-center justify-between gap-6">
          <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#9A968E]">
            <span className="text-[#C9A96E]">
              {String(activeIndex).padStart(2, "0")}
            </span>
            <span className="mx-2 text-white/25">/</span>
            <span>{String(count).padStart(2, "0")}</span>
          </div>

          <div className="relative h-px flex-1 max-w-md bg-white/[0.12] overflow-hidden">
            <div
              ref={progressBarRef}
              className="absolute inset-y-0 left-0 w-full bg-[#C9A96E] origin-left scale-x-0"
            />
          </div>

          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
            ПРОКРУЧИВАЙТЕ ВНИЗ →
          </span>
        </div>
      </div>
    </section>
  );
}
