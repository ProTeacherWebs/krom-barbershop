import type { Metadata } from "next";
import { ArrowUpRight, Clock, Mail, MapPin, Phone, Send } from "lucide-react";
import { ArchitecturalMap } from "@/components/ui/ArchitecturalMap";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { CLUB_INFO } from "@/data/mock-data";

export const metadata: Metadata = {
  title: "Контакты",
  description:
    "Адрес KROM Barbershop в Москве, режим работы, схема прохода от метро, телефон и единый Telegram-бот для записи и напоминаний.",
};

export default function ContactsPage() {
  return (
    <div className="min-h-screen bg-[#09090B] pt-32 pb-24 sm:pt-36 sm:pb-32">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 space-y-16">
        <header className="border-b border-white/[0.1] pb-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C9A96E] mb-5">
            КОНТАКТЫ И ЛОКАЦИЯ
          </div>
          <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl font-normal leading-[0.95] text-[#F3EFE6]">
            Столешников,{" "}
            <em className="italic font-light text-[#C9A96E]">14, стр. 2</em>
          </h1>
        </header>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10">
          <div className="lg:col-span-5 space-y-6">
            <div className="border border-white/[0.1] bg-[#0F0F12] divide-y divide-white/[0.08]">
              <div className="p-6 space-y-1.5">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  <MapPin className="w-3.5 h-3.5" />
                  Адрес
                </div>
                <p className="font-serif text-2xl text-[#F3EFE6]">
                  {CLUB_INFO.address}
                </p>
                <p className="text-sm text-[#9A968E]">{CLUB_INFO.district}</p>
                <p className="text-sm text-[#9A968E]">{CLUB_INFO.metro}</p>
              </div>

              <div className="p-6 space-y-1.5">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  <Clock className="w-3.5 h-3.5" />
                  Часы работы
                </div>
                <p className="font-mono text-base text-[#F3EFE6]">
                  {CLUB_INFO.hours}
                </p>
              </div>

              <div className="p-6 space-y-2">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  <Phone className="w-3.5 h-3.5" />
                  Связь
                </div>
                <a
                  href={CLUB_INFO.phoneHref}
                  className="block font-mono text-base text-[#F3EFE6] hover:text-[#C9A96E] transition-colors"
                >
                  {CLUB_INFO.phone}
                </a>
                <a
                  href={`mailto:${CLUB_INFO.email}`}
                  className="inline-flex items-center gap-2 text-sm text-[#9A968E] hover:text-[#F3EFE6] transition-colors"
                >
                  <Mail className="w-3.5 h-3.5" />
                  {CLUB_INFO.email}
                </a>
              </div>

              <div className="p-6 space-y-4">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                  <Send className="w-3.5 h-3.5" />
                  Telegram-бот и Mini App
                </div>
                <p className="text-sm text-[#9A968E] leading-relaxed">
                  Запись через встроенное приложение, просмотр «Моих записей»,
                  перенос и напоминания за 24 часа и 1 час.
                </p>
                <div className="flex flex-col sm:flex-row gap-3">
                  <MagneticButton href="/booking" className="w-full justify-center">
                    <span>Записаться</span>
                    <ArrowUpRight className="w-4 h-4" />
                  </MagneticButton>
                  <MagneticButton
                    href={CLUB_INFO.telegramBotUrl}
                    external
                    variant="outline"
                    className="w-full justify-center"
                  >
                    <Send className="w-3.5 h-3.5 text-[#C9A96E]" />
                    <span>@{CLUB_INFO.telegramBotUsername}</span>
                  </MagneticButton>
                </div>
              </div>
            </div>
          </div>

          <div className="lg:col-span-7">
            <ArchitecturalMap className="h-full min-h-[420px] lg:min-h-[560px]" />
          </div>
        </div>
      </div>
    </div>
  );
}
