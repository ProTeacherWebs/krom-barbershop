import { ArrowUpRight, Clock, MapPin, Phone, Send } from "lucide-react";
import { ArchitecturalMap } from "@/components/ui/ArchitecturalMap";
import { MagneticButton } from "@/components/ui/MagneticButton";
import { SectionHeader } from "@/components/ui/SectionHeader";
import { CLUB_INFO } from "@/data/mock-data";

export function ContactsCtaSection() {
  return (
    <section
      id="contacts-preview"
      className="relative py-24 sm:py-32 bg-[#0C0C0F] border-t border-white/[0.08]"
    >
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <SectionHeader
          index="06"
          eyebrow="Визит и контакты"
          title={
            <>
              Ждём вас на <em className="text-[#C9A96E] font-light">Тараса Шевченко</em>
            </>
          }
          description="Запишитесь на сайте за 40 секунд или откройте Telegram Mini App для мгновенных напоминаний и переноса в один тап."
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
          <div className="lg:col-span-7">
            <ArchitecturalMap className="h-full min-h-[360px]" />
          </div>

          <div className="lg:col-span-5 flex flex-col justify-between border border-white/[0.1] bg-[#111114] p-7 sm:p-10 gap-8">
            <div className="space-y-6">
              <div className="space-y-2 pb-6 border-b border-white/[0.08]">
                <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E]">
                  <MapPin className="w-3.5 h-3.5" />
                  Адрес клуба
                </div>
                <p className="font-serif text-2xl text-[#F3EFE6]">
                  {CLUB_INFO.address}
                </p>
                <p className="text-sm text-[#9A968E]">{CLUB_INFO.metro}</p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 pb-6 border-b border-white/[0.08]">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
                    <Clock className="w-3.5 h-3.5 text-[#C9A96E]" />
                    Режим работы
                  </div>
                  <p className="text-sm text-[#F3EFE6]">Ежедневно</p>
                  <p className="font-mono text-sm text-[#C9A96E]">10:00 — 22:00</p>
                </div>

                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-2 font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
                    <Phone className="w-3.5 h-3.5 text-[#C9A96E]" />
                    Телефон
                  </div>
                  <a
                    href={CLUB_INFO.phoneHref}
                    className="block font-mono text-sm text-[#F3EFE6] hover:text-[#C9A96E] transition-colors pt-0.5"
                  >
                    {CLUB_INFO.phone}
                  </a>
                  <p className="text-xs text-[#9A968E]">{CLUB_INFO.email}</p>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E]">
                  Единый Telegram-бот
                </div>
                <p className="text-sm leading-relaxed text-[#9A968E]">
                  Привяжите запись с сайта по ссылке после подтверждения — бот
                  напомнит о визите за 24 часа и за 1 час, а после стрижки примет
                  отзыв.
                </p>
              </div>
            </div>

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
                <span>Открыть бот</span>
              </MagneticButton>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
