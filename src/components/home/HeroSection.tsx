"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import Link from "next/link";
import gsap from "gsap";
import { ArrowDown, ArrowUpRight, Clock, Send, Star } from "lucide-react";
import { HeroShaderCanvas } from "@/components/ui/HeroShaderCanvas";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { BARBERS, CLUB_INFO } from "@/data/mock-data";
import type { BarberProfile } from "@/types/barbershop";

interface HeroSectionProps {
  nearestBarber?: BarberProfile;
}

export function HeroSection({ nearestBarber = BARBERS[3] }: HeroSectionProps) {
  const sectionRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    const prefersReduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;
    if (prefersReduced) return;

    const ctx = gsap.context(() => {
      const tl = gsap.timeline({ defaults: { ease: "power3.out" } });
      tl.fromTo(
        "[data-hero-reveal]",
        { y: 42, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.95, stagger: 0.09 }
      ).fromTo(
        "[data-hero-card]",
        { y: 28, opacity: 0, scale: 0.97 },
        { y: 0, opacity: 1, scale: 1, duration: 1.05 },
        "-=0.7"
      );
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <section
      ref={sectionRef}
      className="relative min-h-[100svh] w-full flex flex-col justify-between overflow-hidden bg-[#09090B] pt-24 pb-10"
    >
      {/* Интерактивный WebGL-шейдер (тёмный жидкий обсидиан / латунь) */}
      <HeroShaderCanvas />

      {/* Тонкая архитектурная сетка-линейка */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 mx-auto max-w-[1440px] border-x border-white/[0.04]"
      />

      {/* Верхняя мета-полоса */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 pt-4">
        <div
          data-hero-reveal
          className="flex flex-wrap items-center justify-between gap-4 border-b border-white/[0.09] pb-4 font-mono text-[10px] sm:text-[11px] uppercase tracking-[0.22em] text-[#9A968E]"
        >
          <div className="flex items-center gap-3">
            <span className="h-1.5 w-1.5 rounded-full bg-[#C9A96E] animate-pulse" />
            <span>{CLUB_INFO.address}</span>
          </div>
          <div className="flex items-center gap-6">
            <span className="hidden sm:inline">{CLUB_INFO.hours}</span>
            <span className="inline-flex items-center gap-1.5 text-[#F3EFE6]">
              <Star className="w-3 h-3 fill-[#C9A96E] text-[#C9A96E]" />
              {CLUB_INFO.rating}
              <span className="text-[#9A968E]">({CLUB_INFO.reviewsTotal})</span>
            </span>
          </div>
        </div>
      </div>

      {/* Главная асимметричная editorial-композиция (Oversight Supply / Recent.design) */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12 py-12 lg:py-16">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-10 items-end">
          {/* Левая колонка: монументальный заголовок + CTA */}
          <div className="lg:col-span-8 space-y-8">
            <div
              data-hero-reveal
              className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C9A96E]"
            >
              00 / МУЖСКОЙ КЛУБ СТРИЖКИ И БРИТЬЯ
            </div>

            <h1 className="font-serif font-normal text-[clamp(3.3rem,8.4vw,7.4rem)] leading-[0.92] tracking-[-0.025em] text-[#F3EFE6]">
              <span data-hero-reveal className="block">
                Точность формы.
              </span>
              <span
                data-hero-reveal
                className="block italic font-light text-[#C9A96E]"
              >
                Культура тишины.
              </span>
            </h1>

            <p
              data-hero-reveal
              className="max-w-xl text-base sm:text-lg leading-relaxed text-[#F3EFE6]/72 font-light"
            >
              Архитектурные мужские стрижки, королевское бритьё и спокойный ритм
              на улице Тараса Шевченко в Ташкенте. Мгновенная онлайн-запись на
              сайте и в Telegram — без звонков и ожидания.
            </p>

            <div
              data-hero-reveal
              className="flex flex-wrap items-center gap-4 pt-2"
            >
              <MagneticButton href="/booking" size="lg" cursorLabel="BOOK">
                <span>Записаться онлайн</span>
                <ArrowUpRight className="w-4 h-4" strokeWidth={1.7} />
              </MagneticButton>

              <MagneticButton
                href={CLUB_INFO.telegramBotUrl}
                external
                variant="outline"
                size="lg"
              >
                <Send className="w-3.5 h-3.5 text-[#C9A96E]" strokeWidth={1.6} />
                <span>Запись в Telegram</span>
              </MagneticButton>
            </div>
          </div>

          {/* Правая колонка: editorial карточка интерьера + ближайший слот */}
          <div className="lg:col-span-4" data-hero-card>
            <div className="group border border-white/[0.12] bg-[#111114]/82 backdrop-blur-xl p-3.5 transition-colors hover:border-[#C9A96E]/45">
              <div className="relative aspect-[16/10] w-full overflow-hidden bg-[#09090B]">
                <Image
                  src="/images/atelier-interior.jpg"
                  alt="Интерьер клуба KROM Barbershop"
                  fill
                  priority
                  sizes="(max-width: 1024px) 100vw, 420px"
                  className="object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/70 via-transparent to-transparent" />
                <div className="absolute bottom-3 left-3 right-3 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-[#F3EFE6]/90">
                  <span>ЗАЛ №1 · 4 КРЕСЛА</span>
                  <span className="text-[#C9A96E]">ОТКРЫТО</span>
                </div>
              </div>

              <div className="pt-4 pb-1 px-1 space-y-3">
                <div className="flex items-center justify-between text-[11px] font-mono uppercase tracking-[0.16em] text-[#9A968E]">
                  <span className="inline-flex items-center gap-1.5">
                    <Clock className="w-3.5 h-3.5 text-[#C9A96E]" />
                    Ближайшее окно
                  </span>
                  <span className="text-[#F3EFE6]">
                    {nearestBarber.nextSlotLabel}
                  </span>
                </div>

                <div className="h-px w-full bg-white/[0.08]" />

                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="text-sm text-[#F3EFE6] font-medium">
                      {nearestBarber.name}
                    </p>
                    <p className="text-xs text-[#9A968E]">
                      {nearestBarber.grade}
                    </p>
                  </div>
                  <Link
                    href={`/booking?barber=${nearestBarber.slug}&time=${nearestBarber.nextSlotTime}`}
                    className="border border-white/15 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.18em] text-[#C9A96E] hover:bg-[#C9A96E] hover:text-[#09090B] transition-colors"
                  >
                    Занять
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Нижний край Hero: бегущая строка-разделитель и индикатор скролла */}
      <div className="relative z-10 mx-auto w-full max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div
          data-hero-reveal
          className="flex items-center justify-between border-t border-white/[0.09] pt-5 font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]"
        >
          <div className="flex items-center gap-8 overflow-hidden">
            <span>СТРИЖКИ НОЖНИЦАМИ</span>
            <span className="hidden sm:inline text-[#C9A96E]">·</span>
            <span className="hidden sm:inline">КОРОЛЕВСКОЕ БРИТЬЁ</span>
            <span className="hidden md:inline text-[#C9A96E]">·</span>
            <span className="hidden md:inline">ОНЛАЙН-ЗАПИСЬ 24/7</span>
          </div>
          <a
            href="#manifesto"
            className="inline-flex items-center gap-2 text-[#F3EFE6]/75 hover:text-[#C9A96E] transition-colors shrink-0"
          >
            <span>Листать</span>
            <ArrowDown className="w-3.5 h-3.5 animate-bounce" />
          </a>
        </div>
      </div>
    </section>
  );
}
