"use client";

import { useEffect, useRef } from "react";
import Image from "next/image";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { ATMOSPHERE_RITUALS } from "@/data/mock-data";

export function AtmosphereSection() {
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
      gsap.to("[data-atmo-parallax]", {
        yPercent: 12,
        ease: "none",
        scrollTrigger: {
          trigger: "[data-atmo-frame]",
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
      ref={ref}
      className="relative bg-[#0C0C0F] border-t border-white/[0.08] overflow-hidden"
    >
      {/* Кинематографичный полноширинный lookbook-кадр */}
      <div
        data-atmo-frame
        className="relative h-[56vh] min-h-[380px] max-h-[680px] w-full overflow-hidden"
      >
        <Image
          data-atmo-parallax
          src="/images/atelier-interior.jpg"
          alt="Атмосфера и интерьер KROM Barbershop"
          fill
          sizes="100vw"
          className="object-cover scale-110 -translate-y-6"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0C0C0F] via-[#09090B]/35 to-[#09090B]/40" />

        <div className="absolute inset-0 mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 flex flex-col justify-end pb-12 sm:pb-16">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C9A96E] mb-4">
            04 / АТМОСФЕРА И РИТУАЛ
          </div>
          <h2 className="font-serif text-4xl sm:text-6xl lg:text-7xl font-normal leading-[0.95] text-[#F3EFE6] max-w-3xl">
            Место, в которое хочется прийти{" "}
            <em className="italic font-light text-[#C9A96E]">на полчаса раньше</em>
          </h2>
        </div>
      </div>

      {/* Три столпа ритуала */}
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 py-16 sm:py-20">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-8 lg:gap-12 border-t border-white/[0.1] pt-10">
          {ATMOSPHERE_RITUALS.map((item) => (
            <div key={item.index} className="space-y-4">
              <div className="flex items-center justify-between font-mono text-[11px] uppercase tracking-[0.2em]">
                <span className="text-[#C9A96E]">{item.index}.</span>
                <span className="text-[#9A968E]">{item.meta}</span>
              </div>
              <h3 className="font-serif text-2xl sm:text-3xl text-[#F3EFE6]">
                {item.title}
              </h3>
              <p className="text-sm leading-relaxed text-[#9A968E]">
                {item.description}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Декоративный бегущий сепаратор */}
      <div className="border-y border-white/[0.08] py-4 overflow-hidden bg-[#09090B]">
        <div className="flex w-max animate-krom-marquee whitespace-nowrap font-mono text-[11px] uppercase tracking-[0.28em] text-[#9A968E]">
          {Array.from({ length: 2 }).map((_, loopIdx) => (
            <div key={loopIdx} className="flex items-center gap-10 pr-10">
              <span>PRECISION CUTS</span>
              <span className="text-[#C9A96E]">✦</span>
              <span>ROYAL SHAVE</span>
              <span className="text-[#C9A96E]">✦</span>
              <span>BEARD ARCHITECTURE</span>
              <span className="text-[#C9A96E]">✦</span>
              <span>TELEGRAM MINI APP</span>
              <span className="text-[#C9A96E]">✦</span>
              <span>STOLESHNIKOV 14</span>
              <span className="text-[#C9A96E]">✦</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
