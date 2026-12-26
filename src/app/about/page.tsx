import type { Metadata } from "next";
import Image from "next/image";
import { ArrowUpRight } from "lucide-react";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { CLUB_PILLARS } from "@/data/mock-data";

export const metadata: Metadata = {
  title: "О клубе",
  description:
    "История, философия, стандарты стерилизации и косметика премиального барбершопа KROM на улице Тараса Шевченко в Ташкенте.",
};

const BRANDS = [
  { name: "Davines", role: "Уход за волосами и кожей головы (Италия)" },
  { name: "Lock Stock & Barrel", role: "Матовые пасты и текстурные глины (UK)" },
  { name: "Mizutani", role: "Японские кованые ножницы ручной заточки" },
  { name: "Proraso Single Blade", role: "Классическая линия для королевского бритья" },
];

export default function AboutPage() {
  return (
    <div className="min-h-screen bg-[#09090B] pt-32 pb-24 sm:pt-36 sm:pb-32">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 space-y-24">
        <header className="border-b border-white/[0.1] pb-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C9A96E] mb-5">
            О КЛУБЕ · EST. 2019
          </div>
          <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl font-normal leading-[0.95] text-[#F3EFE6] max-w-4xl">
            Мы построили место, в котором{" "}
            <em className="italic font-light text-[#C9A96E]">
              стрижка снова стала ремеслом
            </em>
          </h1>
        </header>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-center">
          <div className="lg:col-span-7 relative aspect-[16/10] overflow-hidden border border-white/[0.12]">
            <Image
              src="/images/atelier-interior.jpg"
              alt="Пространство клуба KROM"
              fill
              priority
              sizes="(max-width: 1024px) 100vw, 800px"
              className="object-cover"
            />
          </div>
          <div className="lg:col-span-5 space-y-6">
            <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#C9A96E]">
              Атмосфера
            </div>
            <p className="text-base leading-relaxed text-[#F3EFE6]/85">
              KROM появился в 2019 году в тихом дворике на улице Тараса Шевченко
              переулка. Идея была простой: убрать лишний декор, неоновые вывески
              и шум, чтобы гость мог провести час в абсолютном спокойствии.
            </p>
            <p className="text-sm leading-relaxed text-[#9A968E]">
              Архитектурный бетон, чёрная кожа кресел Takara Belmont, тёплый
              направленный свет с индексом цветопередачи CRI 97+ — всё работает
              на то, чтобы каждый миллиметр перехода и контура был безупречен.
            </p>
            <div className="pt-2">
              <MagneticButton href="/booking">
                <span>Записаться в клуб</span>
                <ArrowUpRight className="w-4 h-4" />
              </MagneticButton>
            </div>
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 border-t border-l border-white/[0.1]">
          {CLUB_PILLARS.map((item) => (
            <div
              key={item.index}
              className="border-r border-b border-white/[0.1] p-7 bg-[#0F0F12] space-y-4"
            >
              <div className="font-serif text-4xl text-[#C9A96E]">
                {item.value}
              </div>
              <h2 className="text-lg font-medium text-[#F3EFE6]">{item.title}</h2>
              <p className="text-sm text-[#9A968E] leading-relaxed">
                {item.description}
              </p>
            </div>
          ))}
        </section>

        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start border-t border-white/[0.1] pt-16">
          <div className="lg:col-span-5 space-y-4">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E]">
              Инструменты и косметика
            </div>
            <h2 className="font-serif text-4xl sm:text-5xl text-[#F3EFE6]">
              Только проверенные{" "}
              <em className="italic font-light text-[#C9A96E]">дома</em>
            </h2>
            <p className="text-sm text-[#9A968E] leading-relaxed">
              Мы не экономим на стали, лезвиях и составах. Все средства можно
              протестировать во время укладки и забрать домой.
            </p>
          </div>
          <div className="lg:col-span-7 divide-y divide-white/[0.1] border-y border-white/[0.1]">
            {BRANDS.map((brand) => (
              <div
                key={brand.name}
                className="py-6 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2"
              >
                <span className="font-serif text-2xl sm:text-3xl text-[#F3EFE6]">
                  {brand.name}
                </span>
                <span className="font-mono text-xs text-[#9A968E]">
                  {brand.role}
                </span>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
