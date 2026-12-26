import Link from "next/link";
import { ArrowUpRight, Send } from "lucide-react";
import { CLUB_INFO } from "@/data/mock-data";

export function Footer() {
  return (
    <footer className="relative border-t border-white/[0.1] bg-[#09090B] pt-16 sm:pt-24 overflow-hidden">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-10 pb-16 border-b border-white/[0.1]">
          <div className="lg:col-span-4 space-y-5">
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E]">
              KROM BARBERSHOP · EST. 2019
            </div>
            <p className="text-sm leading-relaxed text-[#9A968E] max-w-sm">
              Мужской клуб стрижки и бритья на улице Тараса Шевченко в Ташкенте. Архитектурная
              точность, тишина и единая цифровая запись без ожидания.
            </p>
            <a
              href={CLUB_INFO.telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2.5 border border-white/15 px-4 py-2.5 font-mono text-[11px] uppercase tracking-[0.16em] text-[#F3EFE6] hover:border-[#C9A96E] hover:text-[#C9A96E] transition-colors"
            >
              <Send className="w-3.5 h-3.5 text-[#C9A96E]" strokeWidth={1.6} />
              <span>@{CLUB_INFO.telegramBotUsername}</span>
            </a>
          </div>

          <div className="lg:col-span-2 space-y-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
              Навигация
            </div>
            <ul className="space-y-2.5 text-sm text-[#F3EFE6]/80">
              <li>
                <Link href="/" className="hover:text-[#C9A96E] transition-colors">
                  Главная
                </Link>
              </li>
              <li>
                <Link href="/services" className="hover:text-[#C9A96E] transition-colors">
                  Услуги и цены
                </Link>
              </li>
              <li>
                <Link href="/barbers" className="hover:text-[#C9A96E] transition-colors">
                  Мастера
                </Link>
              </li>
              <li>
                <Link href="/booking" className="hover:text-[#C9A96E] transition-colors">
                  Онлайн-запись
                </Link>
              </li>
              <li>
                <Link href="/about" className="hover:text-[#C9A96E] transition-colors">
                  О клубе
                </Link>
              </li>
              <li>
                <Link href="/contacts" className="hover:text-[#C9A96E] transition-colors">
                  Контакты
                </Link>
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
              Онлайн-сервис
            </div>
            <ul className="space-y-2.5 text-sm text-[#F3EFE6]/80">
              <li>
                <Link
                  href="/booking"
                  className="hover:text-[#C9A96E] transition-colors"
                >
                  Записаться онлайн
                </Link>
              </li>
              <li>
                <a
                  href={CLUB_INFO.telegramBotUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 hover:text-[#C9A96E] transition-colors"
                >
                  <span>Запись в Telegram</span>
                  <ArrowUpRight className="w-3.5 h-3.5 opacity-60" />
                </a>
              </li>
              <li className="text-[#9A968E] text-xs leading-relaxed pt-1">
                Напоминания о визите за 24 часа и за 1 час, быстрый перенос или
                отмена записи без звонков.
              </li>
            </ul>
          </div>

          <div className="lg:col-span-3 space-y-4">
            <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
              Локация и часы
            </div>
            <div className="space-y-2 text-sm text-[#F3EFE6]/85">
              <p>{CLUB_INFO.address}</p>
              <p className="text-[#9A968E]">{CLUB_INFO.metro}</p>
              <p className="font-mono text-xs text-[#C9A96E] pt-1">
                {CLUB_INFO.hours}
              </p>
              <a
                href={CLUB_INFO.phoneHref}
                className="block pt-2 font-mono text-sm text-[#F3EFE6] hover:text-[#C9A96E] transition-colors"
              >
                {CLUB_INFO.phone}
              </a>
            </div>
          </div>
        </div>

        <div className="py-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
          <span>© 2026 KROM BARBERSHOP. ВСЕ ПРАВА ЗАЩИЩЕНЫ.</span>
          <span>PRECISION GROOMING · TASHKENT</span>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="select-none pointer-events-none border-t border-white/[0.06] overflow-hidden"
      >
        <div className="mx-auto max-w-[1440px] px-4 text-center">
          <div className="font-serif text-[23vw] lg:text-[21vw] leading-[0.82] tracking-[0.14em] text-white/[0.045] -mb-[3vw] pt-4">
            KROM
          </div>
        </div>
      </div>
    </footer>
  );
}
