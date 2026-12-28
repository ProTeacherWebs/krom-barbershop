"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  CalendarDays,
  Clock,
  ExternalLink,
  LogOut,
  Menu,
  MessageSquare,
  Scissors,
  Sparkles,
  X,
} from "lucide-react";
import type { SessionPayload } from "@/lib/auth-edge";
import { cn } from "@/lib/utils";

const NAV_ITEMS = [
  { href: "/admin", label: "Аналитика", icon: BarChart3, exact: true },
  { href: "/admin/bookings", label: "Записи", icon: CalendarDays, exact: false },
  { href: "/admin/barbers", label: "Барберы", icon: Scissors, exact: false },
  { href: "/admin/services", label: "Услуги", icon: Sparkles, exact: false },
  { href: "/admin/schedules", label: "Расписание", icon: Clock, exact: false },
  { href: "/admin/reviews", label: "Отзывы", icon: MessageSquare, exact: false },
];

export function AdminShell({
  session,
  children,
}: {
  session: SessionPayload;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/admin/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
    }
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#111114] border-r border-white/[0.11]">
      <div className="h-20 px-6 flex items-center justify-between border-b border-white/[0.11]">
        <Link href="/admin" className="block">
          <div className="font-serif text-2xl tracking-[0.2em] text-[#F3EFE6] leading-none">
            KROM
          </div>
          <div className="font-mono text-[9px] uppercase tracking-[0.22em] text-[#C9A96E] mt-1">
            ADMIN PANEL
          </div>
        </Link>
        <button
          type="button"
          onClick={() => setMobileOpen(false)}
          className="lg:hidden p-1.5 text-[#9A968E] hover:text-[#F3EFE6]"
          aria-label="Закрыть меню"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 py-6 px-3 space-y-1 overflow-y-auto">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = item.exact
            ? pathname === item.href
            : pathname === item.href || pathname.startsWith(`${item.href}/`);
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-3 px-3.5 py-2.5 text-sm transition-colors border-l-2",
                active
                  ? "border-[#C9A96E] bg-[#C9A96E]/10 text-[#F3EFE6]"
                  : "border-transparent text-[#9A968E] hover:text-[#F3EFE6] hover:bg-white/[0.03]"
              )}
            >
              <Icon
                className={cn(
                  "w-4 h-4 shrink-0",
                  active ? "text-[#C9A96E]" : "text-[#9A968E]"
                )}
                strokeWidth={1.6}
              />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/[0.11] space-y-3">
        <div className="px-2">
          <div className="text-sm text-[#F3EFE6] font-medium truncate">
            {session.name}
          </div>
          <div className="font-mono text-[10px] text-[#9A968E] truncate">
            {session.email}
          </div>
        </div>

        <Link
          href="/"
          target="_blank"
          className="flex items-center gap-2 px-3 py-2 text-xs font-mono uppercase tracking-[0.14em] text-[#9A968E] hover:text-[#C9A96E] border border-white/[0.09] hover:border-[#C9A96E]/40 transition-colors"
        >
          <ExternalLink className="w-3.5 h-3.5" />
          <span>Открыть сайт</span>
        </Link>

        <button
          type="button"
          onClick={handleLogout}
          disabled={loggingOut}
          className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-mono uppercase tracking-[0.14em] text-[#F3EFE6]/80 hover:text-red-300 border border-white/[0.09] hover:border-red-500/40 transition-colors cursor-pointer disabled:opacity-50"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>{loggingOut ? "Выход..." : "Выйти"}</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F3EFE6] flex">
      {/* Desktop sidebar */}
      <aside className="hidden lg:block fixed inset-y-0 left-0 w-64 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile header */}
      <header className="lg:hidden fixed top-0 inset-x-0 h-16 z-30 bg-[#111114]/95 backdrop-blur-md border-b border-white/[0.11] px-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="w-9 h-9 border border-white/[0.14] flex items-center justify-center text-[#F3EFE6]"
            aria-label="Открыть меню"
          >
            <Menu className="w-4 h-4" />
          </button>
          <div>
            <div className="font-serif text-lg tracking-[0.18em] leading-none">
              KROM
            </div>
            <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#C9A96E]">
              Admin
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E] hover:text-[#F3EFE6]"
        >
          Выход
        </button>
      </header>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="lg:hidden fixed inset-0 z-40 flex">
          <div className="w-64 max-w-[80vw] h-full">{sidebarContent}</div>
          <button
            type="button"
            className="flex-1 bg-black/70"
            onClick={() => setMobileOpen(false)}
            aria-label="Закрыть меню"
          />
        </div>
      ) : null}

      {/* Main content */}
      <main className="flex-1 lg:pl-64 pt-16 lg:pt-0 min-w-0">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-10 py-6 sm:py-8">
          {children}
        </div>
      </main>
    </div>
  );
}
