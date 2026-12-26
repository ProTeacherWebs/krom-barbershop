"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CLUB_PILLARS } from "@/data/mock-data";

export function ManifestoSection() {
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
        "[data-manifesto-item]",
        { y: 36, opacity: 0 },
        {
          y: 0,
          opacity: 1,
          duration: 0.85,
          stagger: 0.1,
          ease: "power3.out",
          scrollTrigger: {
            trigger: el,
            start: "top 75%",
            once: true,
          },
        }
      );

      gsap.to("[data-manifesto-img]", {
        yPercent: 10,
        ease: "none",
        scrollTrigger: {
          trigger: "[data-manifesto-frame]",
          start: "top bottom",
          end: "bottom top",
          scrub: true,
        },
      });
    }, el);

    return () => ctx.revert();
  }, []);

  return (
    <section
      id="manifesto"
      ref={ref}
      className="relative py-24 sm:py-32 bg-[#09090B] border-t border-white/[0.06]"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          index="01"
          eyebrow="Философия клуба"
          title={
            <>
              Пространство, где <em className="text-[#C9A96E] font-light">ничто</em> не отвлекает от ремесла
            </>
          }
          description="Мы отказались от громких экранов, потоковой записи и навязанных допуслуг. Оставили только свет, сталь, честную консультацию и уважение к вашему времени."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
          {/* Левая часть: editorial фото с параллаксом */}
          <div className="lg:col-span-5" data-manifesto-frame>
            <div className="relative aspect-[4/3] w-full overflow-hidden border border-white/[0.1] bg-[#111114]">
              <Image
                data-manifesto-img
                src="/images/atelier-detail.jpg"
                alt="Японские ножницы, опасная бритва и эспрессо на чёрном камне"
                fill
                sizes="(max-width: 1024px) 100vw, 560px"
                className="object-cover scale-110 -translate-y-4"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/55 via-transparent to-transparent" />
            </div>
            <div className="mt-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
              <span>ЯПОНСКАЯ КОВАНАЯ СТАЛЬ</span>
              <span>СЕТ №01 · KROM</span>
            </div>

            <blockquote
              data-manifesto-item
              className="mt-10 border-l border-[#C9A96E]/60 pl-5 font-serif italic text-2xl sm:text-[26px] leading-snug text-[#F3EFE6]/90"
            >
              «Стиль мужчины считывается в тишине — по чистоте контура шеи,
              спокойной фактуре и тому, как форма ведёт себя спустя месяц.»
            </blockquote>
          </div>

          {/* Правая часть: архитектурная bento-сетка принципов */}
          <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-2 border-t border-l border-white/[0.1]">
            {CLUB_PILLARS.map((pillar) => (
              <div
                key={pillar.index}
                data-manifesto-item
                className="group border-r border-b border-white/[0.1] p-7 sm:p-9 bg-[#0C0C0F] hover:bg-[#121216] transition-colors duration-300"
              >
                <div className="flex items-start justify-between gap-4 mb-10">
                  <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9A968E]">
                    {pillar.index} /
                  </span>
                  <span className="font-serif text-4xl sm:text-[44px] leading-none text-[#C9A96E] group-hover:translate-x-0.5 transition-transform">
                    {pillar.value}
                  </span>
                </div>
                <h3 className="text-lg font-medium text-[#F3EFE6] mb-3 tracking-[-0.01em]">
                  {pillar.title}
                </h3>
                <p className="text-sm leading-relaxed text-[#9A968E]">
                  {pillar.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
