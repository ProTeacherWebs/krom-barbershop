"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { ArrowUpRight, Menu, Send, X } from "lucide-react";
import { CLUB_INFO } from "@/data/mock-data";
import { cn } from "@/lib/utils";

const NAV_LINKS = [
  { href: "/services", label: "Услуги" },
  { href: "/barbers", label: "Мастера" },
  { href: "/about", label: "О клубе" },
  { href: "/contacts", label: "Контакты" },
];

export function Navbar() {
  const pathname = usePathname();
  const [scrolled, setScrolled] = useState(false);
  const [progress, setProgress] = useState(0);
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 24);
      const max =
        document.documentElement.scrollHeight - window.innerHeight;
      setProgress(max > 0 ? Math.min(1, y / max) : 0);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setMenuOpen(false);
  }, [pathname]);

  useEffect(() => {
    document.body.style.overflow = menuOpen ? "hidden" : "";
    return () => {
      document.body.style.overflow = "";
    };
  }, [menuOpen]);

  return (
    <>
      <header
        className={cn(
          "fixed top-0 left-0 right-0 z-50 transition-all duration-500",
          scrolled
            ? "bg-[#09090B]/88 backdrop-blur-xl border-b border-white/[0.08]"
            : "bg-transparent border-b border-transparent"
        )}
      >
        <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 h-20 flex items-center justify-between gap-6">
          <Link
            href="/"
            className="group flex items-baseline gap-3 text-[#F3EFE6]"
          >
            <span className="font-serif text-2xl sm:text-[26px] tracking-[0.22em] font-medium">
              KROM
            </span>
            <span className="hidden sm:inline-block font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E] group-hover:text-[#C9A96E] transition-colors">
              TASHKENT
            </span>
          </Link>

          <nav
            aria-label="Основная навигация"
            className="hidden md:flex items-center gap-8 lg:gap-10"
          >
            {NAV_LINKS.map((item) => {
              const active =
                pathname === item.href ||
                (item.href !== "/" && pathname.startsWith(item.href));
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "relative py-1 font-mono text-[11px] uppercase tracking-[0.18em] transition-colors",
                    active
                      ? "text-[#C9A96E]"
                      : "text-[#F3EFE6]/75 hover:text-[#F3EFE6]"
                  )}
                >
                  {item.label}
                  {active ? (
                    <motion.span
                      layoutId="nav-active-dot"
                      className="absolute -bottom-1 left-0 right-0 h-px bg-[#C9A96E]"
                    />
                  ) : null}
                </Link>
              );
            })}
          </nav>

          <div className="hidden md:flex items-center gap-5">
            <a
              href={CLUB_INFO.telegramBotUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.16em] text-[#9A968E] hover:text-[#F3EFE6] transition-colors"
            >
              <Send className="w-3.5 h-3.5 text-[#C9A96E]" strokeWidth={1.6} />
              <span>Telegram</span>
            </a>

            <Link
              href="/booking"
              className="inline-flex items-center gap-2 border border-[#C9A96E]/60 bg-[#C9A96E]/10 px-5 py-2.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#F3EFE6] hover:bg-[#C9A96E] hover:text-[#09090B] transition-all duration-300"
            >
              <span>Записаться</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.6} />
            </Link>
          </div>

          <div className="flex md:hidden items-center gap-3">
            <Link
              href="/booking"
              className="border border-[#C9A96E]/70 px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#C9A96E]"
            >
              Запись
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              aria-label={menuOpen ? "Закрыть меню" : "Открыть меню"}
              className="flex h-10 w-10 items-center justify-center border border-white/15 text-[#F3EFE6]"
            >
              {menuOpen ? (
                <X className="w-4 h-4" strokeWidth={1.5} />
              ) : (
                <Menu className="w-4 h-4" strokeWidth={1.5} />
              )}
            </button>
          </div>
        </div>

        <div className="h-px w-full bg-transparent">
          <div
            className="h-full bg-[#C9A96E]/80 origin-left transition-transform duration-100"
            style={{ transform: `scaleX(${progress})` }}
          />
        </div>
      </header>

      <AnimatePresence>
        {menuOpen ? (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            transition={{ duration: 0.3, ease: [0.22, 1, 0.36, 1] }}
            className="fixed inset-0 z-40 bg-[#09090B]/98 backdrop-blur-2xl pt-28 pb-10 px-6 flex flex-col justify-between md:hidden"
          >
            <nav className="flex flex-col divide-y divide-white/10 border-y border-white/10">
              {[
                { href: "/", label: "Главная" },
                ...NAV_LINKS,
                { href: "/booking", label: "Онлайн-запись" },
              ].map((item, idx) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="py-5 flex items-baseline justify-between group"
                >
                  <span className="font-serif text-3xl text-[#F3EFE6] group-hover:text-[#C9A96E] transition-colors">
                    {item.label}
                  </span>
                  <span className="font-mono text-[11px] text-[#9A968E]">
                    0{idx + 1}
                  </span>
                </Link>
              ))}
            </nav>

            <div className="space-y-4">
              <div className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9A968E]">
                {CLUB_INFO.address}
              </div>
              <div className="flex items-center justify-between text-sm text-[#F3EFE6]">
                <a href={CLUB_INFO.phoneHref}>{CLUB_INFO.phone}</a>
                <span className="text-[#9A968E]">10:00 — 22:00</span>
              </div>
              <a
                href={CLUB_INFO.telegramBotUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-2 bg-[#C9A96E] text-[#09090B] py-3.5 font-mono text-xs uppercase tracking-[0.18em]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Открыть Telegram-бот</span>
              </a>
            </div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </>
  );
}
