"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, LogIn, Scissors } from "lucide-react";

export default function BarberLoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data?.error ?? "Не удалось войти в систему");
        return;
      }
      if (data?.user?.role !== "BARBER" && data?.user?.role !== "ADMIN") {
        setError("Недостаточно прав для входа в кабинет мастера.");
        await fetch("/api/auth/logout", { method: "POST" });
        return;
      }
      router.push("/barber");
      router.refresh();
    } catch {
      setError("Ошибка сети. Попробуйте ещё раз.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-[#F3EFE6] flex flex-col items-center justify-center px-5 py-12 relative overflow-hidden">
      <div
        className="pointer-events-none absolute inset-0 opacity-30"
        style={{
          background:
            "radial-gradient(circle at 50% 25%, rgba(201, 169, 110, 0.14), transparent 55%)",
        }}
        aria-hidden="true"
      />

      <div className="relative w-full max-w-md">
        <div className="mb-8 flex items-center justify-between">
          <Link
            href="/"
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#9A968E] hover:text-[#C9A96E] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>На сайт</span>
          </Link>
          <span className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E]">
            MASTER ACCESS
          </span>
        </div>

        <div className="border border-white/[0.11] bg-[#111114] p-7 sm:p-9">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-10 h-10 border border-[#C9A96E]/40 bg-[#C9A96E]/10 flex items-center justify-center text-[#C9A96E]">
              <Scissors className="w-4 h-4" strokeWidth={1.6} />
            </div>
            <div>
              <div className="font-serif text-2xl tracking-[0.16em] text-[#F3EFE6]">
                KROM
              </div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]">
                Кабинет мастера
              </div>
            </div>
          </div>

          <h1 className="font-serif text-3xl text-[#F3EFE6] mb-2">
            Вход для мастеров
          </h1>
          <p className="text-sm text-[#9A968E] mb-7">
            Личное расписание, клиенты, приватные заметки, портфолио и статистика.
          </p>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1.5">
              <label
                htmlFor="barber-email"
                className="block font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]"
              >
                Email
              </label>
              <input
                id="barber-email"
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="artem@krombarber.uz"
                className="w-full h-11 px-3.5 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] placeholder:text-[#9A968E]/50 focus:border-[#C9A96E] focus:outline-none transition-colors"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="barber-password"
                className="block font-mono text-[10px] uppercase tracking-[0.2em] text-[#9A968E]"
              >
                Пароль
              </label>
              <input
                id="barber-password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full h-11 px-3.5 bg-[#18181C] border border-white/[0.11] text-sm text-[#F3EFE6] placeholder:text-[#9A968E]/50 focus:border-[#C9A96E] focus:outline-none transition-colors"
              />
            </div>

            {error ? (
              <div className="border border-red-500/40 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-200">
                {error}
              </div>
            ) : null}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-11 inline-flex items-center justify-center gap-2 bg-[#C9A96E] hover:bg-[#E0C794] disabled:opacity-60 text-[#09090B] font-mono text-[11px] uppercase tracking-[0.2em] font-medium transition-colors cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5" />
              <span>{loading ? "Проверка..." : "Войти"}</span>
            </button>
          </form>
        </div>

        <div className="mt-6 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]/70">
          <span>KROM · Tashkent</span>
          <Link href="/admin/login" className="hover:text-[#C9A96E] transition-colors">
            Вход для админа
          </Link>
        </div>
      </div>
    </div>
  );
}
