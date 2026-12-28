"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  CalendarCheck,
  CheckCircle2,
  Clock,
  ExternalLink,
  MapPin,
  Phone,
  RefreshCw,
  Scissors,
  Send,
  Star,
  X,
} from "lucide-react";
import { CLUB_INFO } from "@/data/mock-data";
import {
  cn,
  formatDuration,
  formatPhoneInput,
  formatPrice,
  getUpcomingDates,
} from "@/lib/utils";
import type { BarberProfile, ServiceCategory, ServiceItem } from "@/types/barbershop";

interface TgThemeParams {
  bg_color?: string;
  secondary_bg_color?: string;
  text_color?: string;
  hint_color?: string;
  button_color?: string;
  button_text_color?: string;
}

interface TgWebApp {
  initData?: string;
  initDataUnsafe?: {
    user?: { id: number; first_name: string; last_name?: string; username?: string };
  };
  themeParams?: TgThemeParams;
  ready?: () => void;
  expand?: () => void;
  openInvoice?: (url: string, cb?: (status: string) => void) => void;
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TgWebApp };
  }
}

interface SlotItem {
  iso: string;
  time: string;
  period: "morning" | "day" | "evening";
  available: boolean;
}

interface TgBookingRecord {
  id: string;
  publicToken: string;
  status: "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED" | "NO_SHOW";
  paymentStatus?: "UNPAID" | "PENDING" | "PAID" | "FAILED" | "REFUNDED";
  paymentProvider?: string | null;
  startsAt: string;
  endsAt: string;
  priceUzs: number;
  durationMin: number;
  clientComment: string | null;
  barber: { id: string; slug: string; name: string; grade: string };
  service: { id: string; slug: string; name: string; durationMin: number; priceUzs: number };
}

const CATEGORY_TABS: Array<{ id: ServiceCategory | "all"; label: string }> = [
  { id: "all", label: "Все" },
  { id: "haircuts", label: "Стрижки" },
  { id: "beard", label: "Борода" },
  { id: "combos", label: "Комплексы" },
  { id: "care", label: "Уход" },
];

const STATUS_META: Record<TgBookingRecord["status"], { label: string; cls: string }> = {
  PENDING: { label: "Ожидает", cls: "border-amber-500/40 text-amber-200" },
  CONFIRMED: { label: "Подтверждена", cls: "border-[#C9A96E]/50 text-[#E0C794]" },
  COMPLETED: { label: "Завершена", cls: "border-emerald-500/40 text-emerald-200" },
  CANCELLED: { label: "Отменена", cls: "border-white/20 text-[#9A968E]" },
  NO_SHOW: { label: "Неявка", cls: "border-red-500/40 text-red-200" },
};

function formatTashkentDateTime(iso: string): string {
  const shifted = new Date(new Date(iso).getTime() + 5 * 60 * 60 * 1000);
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const y = shifted.getUTCFullYear();
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${d}.${m}.${y} в ${hh}:${mm}`;
}

export function TelegramMiniApp({
  services,
  barbers,
}: {
  services: ServiceItem[];
  barbers: BarberProfile[];
}) {
  const dates = useMemo(() => getUpcomingDates(14), []);

  const [tab, setTab] = useState<"book" | "my" | "club">("book");
  const [initData, setInitData] = useState("");
  const [themeStyle, setThemeStyle] = useState<React.CSSProperties>({});

  // Booking wizard state
  const [step, setStep] = useState<1 | 2 | 3 | 4 | 5>(1);
  const [catFilter, setCatFilter] = useState<ServiceCategory | "all">("all");
  const [selectedService, setSelectedService] = useState<ServiceItem | null>(null);
  const [selectedBarber, setSelectedBarber] = useState<BarberProfile | null>(null); // null = any
  const [selectedDate, setSelectedDate] = useState(dates[0]?.iso ?? "");
  const [selectedTime, setSelectedTime] = useState("");
  const [slots, setSlots] = useState<SlotItem[]>([]);
  const [slotsLoading, setSlotsLoading] = useState(false);

  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientComment, setClientComment] = useState("");
  const [paycomEnabled, setPaycomEnabled] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"ON_SITE" | "PAYCOM">("ON_SITE");
  const [paymentPending, setPaymentPending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [bookError, setBookError] = useState<string | null>(null);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [deepLink, setDeepLink] = useState<string | null>(null);

  // My bookings state
  const [myBookings, setMyBookings] = useState<TgBookingRecord[]>([]);
  const [myLoading, setMyLoading] = useState(false);
  const [myError, setMyError] = useState<string | null>(null);

  // Reschedule modal
  const [reschedTarget, setReschedTarget] = useState<TgBookingRecord | null>(null);
  const [reschedDate, setReschedDate] = useState(dates[0]?.iso ?? "");
  const [reschedTime, setReschedTime] = useState("");
  const [reschedSlots, setReschedSlots] = useState<SlotItem[]>([]);
  const [reschedLoading, setReschedLoading] = useState(false);
  const [reschedBusy, setReschedBusy] = useState(false);
  const [reschedError, setReschedError] = useState<string | null>(null);

  // Initialize Telegram WebApp SDK
  useEffect(() => {
    const wa = window.Telegram?.WebApp;
    if (!wa) return;
    wa.ready?.();
    wa.expand?.();

    const rawInit = wa.initData ?? "";
    setInitData(rawInit);

    const tp = wa.themeParams;
    if (tp && Object.keys(tp).length > 0) {
      setThemeStyle({
        "--tg-bg": tp.bg_color || "#09090B",
        "--tg-surface": tp.secondary_bg_color || "#111114",
        "--tg-text": tp.text_color || "#F3EFE6",
        "--tg-hint": tp.hint_color || "#9A968E",
        "--tg-accent": tp.button_color || "#C9A96E",
        "--tg-accent-text": tp.button_text_color || "#09090B",
      } as React.CSSProperties);
    }

    const tgUser = wa.initDataUnsafe?.user;
    if (tgUser?.first_name) {
      setClientName((prev) => prev || tgUser.first_name);
    }

    if (rawInit) {
      fetch("/api/tg/me", { headers: { "X-Telegram-Init-Data": rawInit } })
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.client?.name) setClientName(data.client.name);
          if (data?.client?.phone) setClientPhone(formatPhoneInput(data.client.phone));
          if (data?.paycomEnabled) setPaycomEnabled(true);
        })
        .catch(() => {});
    }
  }, []);

  // Load slots when on step 3
  useEffect(() => {
    if (step !== 3 || !selectedService || !selectedDate) return;
    let active = true;
    setSlotsLoading(true);
    setSelectedTime("");
    const qs = new URLSearchParams({
      date: selectedDate,
      serviceId: selectedService.id,
    });
    if (selectedBarber) qs.set("barberId", selectedBarber.id);

    fetch(`/api/slots?${qs.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setSlots(data.slots ?? []);
      })
      .catch(() => {
        if (active) setSlots([]);
      })
      .finally(() => {
        if (active) setSlotsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [step, selectedService, selectedBarber, selectedDate]);

  const loadMyBookings = useCallback(async () => {
    if (!initData) return;
    setMyLoading(true);
    setMyError(null);
    try {
      const res = await fetch("/api/tg/bookings", {
        headers: { "X-Telegram-Init-Data": initData },
        cache: "no-store",
      });
      const data = await res.json();
      if (!res.ok) {
        setMyError(data?.error ?? "Не удалось загрузить записи");
        return;
      }
      setMyBookings(data.bookings ?? []);
    } catch {
      setMyError("Ошибка сети");
    } finally {
      setMyLoading(false);
    }
  }, [initData]);

  useEffect(() => {
    if (tab === "my" && initData) {
      loadMyBookings();
    }
  }, [tab, initData, loadMyBookings]);

  // Reschedule modal slots
  useEffect(() => {
    if (!reschedTarget || !reschedDate) return;
    let active = true;
    setReschedLoading(true);
    setReschedTime("");
    const qs = new URLSearchParams({
      date: reschedDate,
      serviceId: reschedTarget.service.id,
      barberId: reschedTarget.barber.id,
    });
    fetch(`/api/slots?${qs.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => {
        if (active) setReschedSlots(data.slots ?? []);
      })
      .catch(() => {
        if (active) setReschedSlots([]);
      })
      .finally(() => {
        if (active) setReschedLoading(false);
      });
    return () => {
      active = false;
    };
  }, [reschedTarget, reschedDate]);

  async function handleBookSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedService || !selectedDate || !selectedTime) return;
    setSubmitting(true);
    setBookError(null);

    try {
      const endpoint = initData ? "/api/tg/bookings" : "/api/bookings";
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (initData) headers["X-Telegram-Init-Data"] = initData;

      const res = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify({
          serviceId: selectedService.id,
          barberId: selectedBarber?.id,
          date: selectedDate,
          time: selectedTime,
          clientName,
          clientPhone,
          clientComment: clientComment || undefined,
          ...(initData && paycomEnabled ? { paymentMethod } : {}),
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setBookError(data?.error ?? "Слот только что заняли. Выберите другое время.");
        if (Array.isArray(data?.slots)) setSlots(data.slots);
        setSelectedTime("");
        setStep(3);
        return;
      }
      if (!res.ok) {
        setBookError(data?.error ?? "Не удалось оформить запись");
        return;
      }
      setCreatedToken(data?.booking?.publicToken ?? null);
      setDeepLink(data?.telegramDeepLink ?? null);
      if (data?.paymentRequired) {
        setPaymentPending(true);
        if (data?.invoiceLink && window.Telegram?.WebApp?.openInvoice) {
          window.Telegram.WebApp.openInvoice(data.invoiceLink, (status) => {
            if (status === "paid") setPaymentPending(false);
          });
        }
      } else {
        setPaymentPending(false);
      }
      setStep(5);
    } catch {
      setBookError("Ошибка сети. Попробуйте снова.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleCancelBooking(id: string) {
    if (!initData) return;
    if (!window.confirm("Отменить эту запись?")) return;
    const res = await fetch(`/api/tg/bookings/${id}`, {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json",
        "X-Telegram-Init-Data": initData,
      },
      body: JSON.stringify({ action: "cancel" }),
    });
    if (res.ok) {
      await loadMyBookings();
    }
  }

  async function handleRescheduleSubmit() {
    if (!reschedTarget || !reschedTime || !initData) return;
    setReschedBusy(true);
    setReschedError(null);
    try {
      const res = await fetch(`/api/tg/bookings/${reschedTarget.id}`, {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "X-Telegram-Init-Data": initData,
        },
        body: JSON.stringify({
          action: "reschedule",
          date: reschedDate,
          time: reschedTime,
        }),
      });
      const data = await res.json();
      if (res.status === 409) {
        setReschedError(data?.error ?? "Слот занят");
        if (Array.isArray(data?.slots)) setReschedSlots(data.slots);
        setReschedTime("");
        return;
      }
      if (!res.ok) {
        setReschedError(data?.error ?? "Не удалось перенести запись");
        return;
      }
      setReschedTarget(null);
      await loadMyBookings();
    } finally {
      setReschedBusy(false);
    }
  }

  function resetWizard() {
    setStep(1);
    setSelectedService(null);
    setSelectedBarber(null);
    setSelectedTime("");
    setClientComment("");
    setBookError(null);
    setCreatedToken(null);
    setDeepLink(null);
    setPaymentPending(false);
    setPaymentMethod("ON_SITE");
  }

  const filteredServices = services.filter(
    (s) => s.isActive && (catFilter === "all" || s.category === catFilter)
  );
  const availableBarbers = selectedService
    ? barbers.filter(
        (b) =>
          b.isActive &&
          (b.serviceIds.length === 0 || b.serviceIds.includes(selectedService.id))
      )
    : barbers.filter((b) => b.isActive);

  return (
    <div
      style={themeStyle}
      className="min-h-screen bg-[var(--tg-bg,#09090B)] text-[var(--tg-text,#F3EFE6)] pb-24"
    >
      {/* Compact top bar */}
      <header className="sticky top-0 z-20 bg-[var(--tg-surface,#111114)]/95 backdrop-blur-md border-b border-white/[0.1] px-4 py-3.5 flex items-center justify-between">
        <div>
          <div className="font-serif text-xl tracking-[0.2em] leading-none">KROM</div>
          <div className="font-mono text-[9px] uppercase tracking-[0.2em] text-[#C9A96E] mt-1">
            TASHKENT · MINI APP
          </div>
        </div>
        {tab === "book" && step > 1 && step < 5 ? (
          <button
            type="button"
            onClick={() => setStep((prev) => (prev > 1 ? ((prev - 1) as 1 | 2 | 3 | 4) : 1))}
            className="px-2.5 py-1 border border-white/[0.14] font-mono text-[10px] uppercase text-[var(--tg-hint,#9A968E)] cursor-pointer"
          >
            Назад
          </button>
        ) : null}
      </header>

      <div className="max-w-lg mx-auto px-4 py-5 space-y-5">
        {tab === "book" ? (
          <>
            {/* Step indicator */}
            {step < 5 ? (
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((num) => (
                  <div
                    key={num}
                    className={cn(
                      "h-1 transition-colors",
                      num <= step ? "bg-[#C9A96E]" : "bg-white/[0.1]"
                    )}
                  />
                ))}
              </div>
            ) : null}

            {/* Step 1: Service */}
            {step === 1 ? (
              <div className="space-y-4">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                    ШАГ 1 / 4
                  </div>
                  <h1 className="font-serif text-2xl mt-0.5">Выберите услугу</h1>
                </div>

                <div className="flex gap-1.5 overflow-x-auto pb-1">
                  {CATEGORY_TABS.map((c) => (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => setCatFilter(c.id)}
                      className={cn(
                        "shrink-0 px-3 py-1.5 font-mono text-[10px] uppercase border cursor-pointer",
                        catFilter === c.id
                          ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                          : "border-white/[0.12] text-[var(--tg-hint,#9A968E)]"
                      )}
                    >
                      {c.label}
                    </button>
                  ))}
                </div>

                <div className="space-y-2.5">
                  {filteredServices.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        setSelectedService(s);
                        setStep(2);
                      }}
                      className="w-full text-left p-4 bg-[var(--tg-surface,#111114)] border border-white/[0.11] hover:border-[#C9A96E]/60 transition-colors cursor-pointer"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="font-medium text-sm">{s.name}</div>
                        <div className="font-mono text-xs text-[#C9A96E] shrink-0">
                          {formatPrice(s.priceUzs)}
                        </div>
                      </div>
                      <div className="text-xs text-[var(--tg-hint,#9A968E)] mt-1 line-clamp-2">
                        {s.description}
                      </div>
                      <div className="font-mono text-[10px] text-[var(--tg-hint,#9A968E)] mt-2 inline-flex items-center gap-1">
                        <Clock className="w-3 h-3" />
                        {formatDuration(s.durationMin)}
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Step 2: Barber */}
            {step === 2 ? (
              <div className="space-y-4">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                    ШАГ 2 / 4
                  </div>
                  <h1 className="font-serif text-2xl mt-0.5">Выберите мастера</h1>
                  {selectedService ? (
                    <p className="text-xs text-[var(--tg-hint,#9A968E)] mt-1">
                      {selectedService.name} · {formatPrice(selectedService.priceUzs)}
                    </p>
                  ) : null}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedBarber(null);
                    setStep(3);
                  }}
                  className="w-full p-4 bg-[#C9A96E]/10 border border-[#C9A96E]/50 text-left cursor-pointer"
                >
                  <div className="text-sm font-medium">Любой свободный мастер</div>
                  <div className="text-xs text-[var(--tg-hint,#9A968E)] mt-0.5">
                    Максимум доступных слотов на выбранную дату
                  </div>
                </button>

                <div className="space-y-2.5">
                  {availableBarbers.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => {
                        setSelectedBarber(b);
                        setStep(3);
                      }}
                      className="w-full p-3.5 bg-[var(--tg-surface,#111114)] border border-white/[0.11] hover:border-[#C9A96E]/60 flex items-center gap-3.5 text-left cursor-pointer"
                    >
                      <div className="relative w-14 h-16 shrink-0 bg-[#18181C] overflow-hidden border border-white/[0.08]">
                        <Image
                          src={b.photoUrl}
                          alt={b.name}
                          fill
                          className="object-cover"
                          sizes="56px"
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-medium truncate">{b.name}</div>
                        <div className="text-xs text-[#C9A96E]">{b.grade}</div>
                        <div className="flex items-center gap-2 font-mono text-[10px] text-[var(--tg-hint,#9A968E)] mt-1">
                          <span className="inline-flex items-center gap-0.5 text-[#C9A96E]">
                            <Star className="w-3 h-3 fill-[#C9A96E]" />
                            {b.ratingAvg.toFixed(1)}
                          </span>
                          <span>·</span>
                          <span className="truncate">{b.nextSlotLabel}</span>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              </div>
            ) : null}

            {/* Step 3: Date & time */}
            {step === 3 ? (
              <div className="space-y-4">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                    ШАГ 3 / 4
                  </div>
                  <h1 className="font-serif text-2xl mt-0.5">Дата и время</h1>
                </div>

                {initData && paycomEnabled ? (
                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] uppercase text-[var(--tg-hint,#9A968E)]">
                      Способ оплаты
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("ON_SITE")}
                        className={cn(
                          "h-10 border font-mono text-[10px] uppercase cursor-pointer",
                          paymentMethod === "ON_SITE"
                            ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                            : "border-white/[0.12] bg-[#18181C] text-[#9A968E]"
                        )}
                      >
                        В клубе
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("PAYCOM")}
                        className={cn(
                          "h-10 border font-mono text-[10px] uppercase cursor-pointer",
                          paymentMethod === "PAYCOM"
                            ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                            : "border-white/[0.12] bg-[#18181C] text-[#9A968E]"
                        )}
                      >
                        Payme онлайн
                      </button>
                    </div>
                  </div>
                ) : null}

                {bookError ? (
                  <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                    {bookError}
                  </div>
                ) : null}

                <div className="flex gap-2 overflow-x-auto pb-1">
                  {dates.map((d) => (
                    <button
                      key={d.iso}
                      type="button"
                      onClick={() => setSelectedDate(d.iso)}
                      className={cn(
                        "shrink-0 w-16 py-2.5 border text-center cursor-pointer",
                        selectedDate === d.iso
                          ? "border-[#C9A96E] bg-[#C9A96E] text-[#09090B]"
                          : "border-white/[0.12] bg-[var(--tg-surface,#111114)] text-[var(--tg-text,#F3EFE6)]"
                      )}
                    >
                      <div className="font-mono text-[9px] uppercase opacity-75">
                        {d.dayShort}
                      </div>
                      <div className="font-mono text-base font-medium leading-tight">
                        {d.dayNum}
                      </div>
                      <div className="font-mono text-[9px] opacity-75">
                        {d.monthShort}
                      </div>
                    </button>
                  ))}
                </div>

                <div className="space-y-2">
                  <div className="font-mono text-[10px] uppercase tracking-[0.18em] text-[var(--tg-hint,#9A968E)]">
                    Свободное время
                  </div>
                  {slotsLoading ? (
                    <div className="py-8 text-center text-xs font-mono text-[var(--tg-hint,#9A968E)]">
                      <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                      Проверяем расписание...
                    </div>
                  ) : slots.filter((s) => s.available).length === 0 ? (
                    <div className="py-8 text-center text-xs text-[var(--tg-hint,#9A968E)] border border-white/[0.08] bg-[var(--tg-surface,#111114)]">
                      На эту дату свободных слотов нет. Выберите другой день.
                    </div>
                  ) : (
                    <div className="grid grid-cols-3 gap-2">
                      {slots
                        .filter((s) => s.available)
                        .map((s) => (
                          <button
                            key={s.time}
                            type="button"
                            onClick={() => {
                              setSelectedTime(s.time);
                              setBookError(null);
                              setStep(4);
                            }}
                            className={cn(
                              "h-11 font-mono text-sm border cursor-pointer transition-colors",
                              selectedTime === s.time
                                ? "border-[#C9A96E] bg-[#C9A96E] text-[#09090B]"
                                : "border-white/[0.12] bg-[var(--tg-surface,#111114)] hover:border-[#C9A96E]"
                            )}
                          >
                            {s.time}
                          </button>
                        ))}
                    </div>
                  )}
                </div>
              </div>
            ) : null}

            {/* Step 4: Details */}
            {step === 4 && selectedService ? (
              <form onSubmit={handleBookSubmit} className="space-y-4">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                    ШАГ 4 / 4
                  </div>
                  <h1 className="font-serif text-2xl mt-0.5">Подтверждение</h1>
                </div>

                <div className="p-4 bg-[var(--tg-surface,#111114)] border border-[#C9A96E]/35 space-y-1.5 text-sm">
                  <div className="font-medium">{selectedService.name}</div>
                  <div className="text-xs text-[var(--tg-hint,#9A968E)]">
                    Мастер: {selectedBarber?.name ?? "Любой свободный"}
                  </div>
                  <div className="font-mono text-xs text-[#C9A96E]">
                    {selectedDate} · {selectedTime} · {formatPrice(selectedService.priceUzs)}
                  </div>
                </div>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[var(--tg-hint,#9A968E)]">
                    Ваше имя
                  </span>
                  <input
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="Как к вам обращаться"
                    className="w-full h-11 px-3.5 bg-[#18181C] border border-white/[0.12] text-sm text-[#F3EFE6]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[var(--tg-hint,#9A968E)]">
                    Телефон
                  </span>
                  <input
                    required
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(formatPhoneInput(e.target.value))}
                    placeholder="+998 (90) 123-45-67"
                    className="w-full h-11 px-3.5 bg-[#18181C] border border-white/[0.12] text-sm text-[#F3EFE6]"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="font-mono text-[10px] uppercase text-[var(--tg-hint,#9A968E)]">
                    Пожелание (опционально)
                  </span>
                  <textarea
                    rows={2}
                    value={clientComment}
                    onChange={(e) => setClientComment(e.target.value)}
                    className="w-full p-3 bg-[#18181C] border border-white/[0.12] text-sm text-[#F3EFE6]"
                  />
                </label>

                {initData && paycomEnabled ? (
                  <div className="space-y-1.5">
                    <span className="font-mono text-[10px] uppercase text-[var(--tg-hint,#9A968E)]">
                      Способ оплаты
                    </span>
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("ON_SITE")}
                        className={cn(
                          "h-10 border font-mono text-[10px] uppercase cursor-pointer",
                          paymentMethod === "ON_SITE"
                            ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                            : "border-white/[0.12] bg-[#18181C] text-[#9A968E]"
                        )}
                      >
                        В клубе
                      </button>
                      <button
                        type="button"
                        onClick={() => setPaymentMethod("PAYCOM")}
                        className={cn(
                          "h-10 border font-mono text-[10px] uppercase cursor-pointer",
                          paymentMethod === "PAYCOM"
                            ? "border-[#C9A96E] bg-[#C9A96E]/15 text-[#F3EFE6]"
                            : "border-white/[0.12] bg-[#18181C] text-[#9A968E]"
                        )}
                      >
                        Payme онлайн
                      </button>
                    </div>
                  </div>
                ) : null}

                {bookError ? (
                  <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                    {bookError}
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 bg-[var(--tg-accent,#C9A96E)] text-[var(--tg-accent-text,#09090B)] font-mono text-xs uppercase tracking-[0.2em] font-medium cursor-pointer disabled:opacity-60"
                >
                  {submitting ? "Оформление..." : "Записаться"}
                </button>
              </form>
            ) : null}

            {/* Step 5: Success */}
            {step === 5 ? (
              <div className="p-6 bg-[var(--tg-surface,#111114)] border border-[#C9A96E]/45 text-center space-y-4">
                <CheckCircle2 className="w-12 h-12 text-[#C9A96E] mx-auto" strokeWidth={1.4} />
                <h2 className="font-serif text-3xl">
                  {paymentPending ? "Ожидает оплаты Payme" : "Запись подтверждена"}
                </h2>
                {createdToken ? (
                  <div className="font-mono text-lg tracking-[0.18em] text-[#C9A96E]">
                    {createdToken}
                  </div>
                ) : null}
                <p className="text-xs text-[var(--tg-hint,#9A968E)]">
                  {paymentPending
                    ? "Слот зарезервирован на 10 минут. Завершите оплату в окне Payme или в чате бота."
                    : "Мы отправим напоминание за 24 часа и за 1 час до визита в Telegram."}
                </p>
                {deepLink ? (
                  <a
                    href={deepLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="w-full h-11 inline-flex items-center justify-center gap-2 border border-[#C9A96E]/60 text-[#C9A96E] font-mono text-[11px] uppercase tracking-[0.16em]"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Открыть в боте</span>
                  </a>
                ) : null}
                <div className="flex gap-2 pt-2">
                  <button
                    type="button"
                    onClick={resetWizard}
                    className="flex-1 h-10 border border-white/[0.14] font-mono text-[10px] uppercase cursor-pointer"
                  >
                    Новая запись
                  </button>
                  {initData ? (
                    <button
                      type="button"
                      onClick={() => {
                        resetWizard();
                        setTab("my");
                      }}
                      className="flex-1 h-10 bg-[#C9A96E] text-[#09090B] font-mono text-[10px] uppercase font-medium cursor-pointer"
                    >
                      Мои записи
                    </button>
                  ) : null}
                </div>
              </div>
            ) : null}
          </>
        ) : null}

        {/* My Bookings Tab */}
        {tab === "my" ? (
          <div className="space-y-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                ВАШИ ВИЗИТЫ
              </div>
              <h1 className="font-serif text-2xl mt-0.5">Мои записи</h1>
            </div>

            {!initData ? (
              <div className="p-5 bg-[var(--tg-surface,#111114)] border border-white/[0.11] text-center space-y-3">
                <p className="text-sm text-[var(--tg-hint,#9A968E)]">
                  Чтобы увидеть личные записи, откройте Mini App внутри Telegram-бота.
                </p>
                <a
                  href={CLUB_INFO.telegramBotUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#C9A96E] text-[#09090B] font-mono text-[11px] uppercase font-medium"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>@{CLUB_INFO.telegramBotUsername}</span>
                </a>
              </div>
            ) : myLoading ? (
              <div className="py-10 text-center text-xs font-mono text-[var(--tg-hint,#9A968E)]">
                <RefreshCw className="w-4 h-4 animate-spin inline mr-2" />
                Загрузка...
              </div>
            ) : myError ? (
              <div className="border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
                {myError}
              </div>
            ) : myBookings.length === 0 ? (
              <div className="p-6 bg-[var(--tg-surface,#111114)] border border-white/[0.11] text-center space-y-3">
                <p className="text-sm text-[var(--tg-hint,#9A968E)]">
                  У вас пока нет записей.
                </p>
                <button
                  type="button"
                  onClick={() => setTab("book")}
                  className="px-4 py-2 bg-[#C9A96E] text-[#09090B] font-mono text-[10px] uppercase font-medium cursor-pointer"
                >
                  Записаться сейчас
                </button>
              </div>
            ) : (
              <div className="space-y-3">
                {myBookings.map((b) => {
                  const canEdit =
                    b.status === "PENDING" || b.status === "CONFIRMED";
                  return (
                    <div
                      key={b.id}
                      className="p-4 bg-[var(--tg-surface,#111114)] border border-white/[0.11] space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="font-mono text-xs text-[#C9A96E]">
                            {formatTashkentDateTime(b.startsAt)}
                          </div>
                          <div className="text-sm font-medium mt-0.5">
                            {b.service.name}
                          </div>
                          <div className="text-xs text-[var(--tg-hint,#9A968E)]">
                            {b.barber.name} · {formatPrice(b.priceUzs)}
                          </div>
                          {b.paymentStatus === "PAID" ? (
                            <span className="inline-block mt-1 px-1.5 py-0.5 border border-emerald-500/40 text-emerald-300 font-mono text-[9px] uppercase">
                              Оплачено Payme
                            </span>
                          ) : b.paymentStatus === "PENDING" ? (
                            <span className="inline-block mt-1 px-1.5 py-0.5 border border-amber-500/40 text-amber-200 font-mono text-[9px] uppercase">
                              Ожидает оплату
                            </span>
                          ) : b.paymentStatus === "REFUNDED" ? (
                            <span className="inline-block mt-1 px-1.5 py-0.5 border border-white/20 text-[#9A968E] font-mono text-[9px] uppercase">
                              Возврат
                            </span>
                          ) : null}
                        </div>
                        <span
                          className={cn(
                            "shrink-0 px-2 py-0.5 border font-mono text-[9px] uppercase",
                            STATUS_META[b.status].cls
                          )}
                        >
                          {STATUS_META[b.status].label}
                        </span>
                      </div>

                      {canEdit ? (
                        <div className="flex gap-2 pt-1">
                          <button
                            type="button"
                            onClick={() => {
                              setReschedTarget(b);
                              setReschedDate(dates[0]?.iso ?? "");
                              setReschedTime("");
                              setReschedError(null);
                            }}
                            className="flex-1 h-9 border border-[#C9A96E]/45 text-[#C9A96E] font-mono text-[10px] uppercase cursor-pointer"
                          >
                            Перенести
                          </button>
                          <button
                            type="button"
                            onClick={() => handleCancelBooking(b.id)}
                            className="flex-1 h-9 border border-white/[0.14] text-[var(--tg-hint,#9A968E)] font-mono text-[10px] uppercase cursor-pointer"
                          >
                            Отменить
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ) : null}

        {/* Club Contacts Tab */}
        {tab === "club" ? (
          <div className="space-y-4">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                КОНТАКТЫ
              </div>
              <h1 className="font-serif text-2xl mt-0.5">KROM Barbershop</h1>
            </div>

            <div className="p-5 bg-[var(--tg-surface,#111114)] border border-white/[0.11] space-y-4 text-sm">
              <div className="flex items-start gap-3">
                <MapPin className="w-4 h-4 text-[#C9A96E] shrink-0 mt-0.5" />
                <div>
                  <div>{CLUB_INFO.address}</div>
                  <div className="text-xs text-[var(--tg-hint,#9A968E)]">
                    {CLUB_INFO.metro}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-3">
                <Clock className="w-4 h-4 text-[#C9A96E] shrink-0" />
                <span>{CLUB_INFO.hours}</span>
              </div>
              <div className="flex items-center gap-3">
                <Phone className="w-4 h-4 text-[#C9A96E] shrink-0" />
                <a href={CLUB_INFO.phoneHref} className="font-mono">
                  {CLUB_INFO.phone}
                </a>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2.5">
              <a
                href={CLUB_INFO.telegramBotUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="h-11 bg-[#C9A96E] text-[#09090B] flex items-center justify-center gap-2 font-mono text-[11px] uppercase font-medium"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Telegram-бот</span>
              </a>
              <Link
                href="/"
                className="h-11 border border-white/[0.14] flex items-center justify-center gap-2 font-mono text-[11px] uppercase"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>Открыть полный сайт</span>
              </Link>
            </div>
          </div>
        ) : null}
      </div>

      {/* Bottom Tab Bar */}
      <nav className="fixed bottom-0 inset-x-0 z-20 bg-[var(--tg-surface,#111114)]/95 backdrop-blur-md border-t border-white/[0.1] grid grid-cols-3 h-16">
        <button
          type="button"
          onClick={() => setTab("book")}
          className={cn(
            "flex flex-col items-center justify-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] cursor-pointer",
            tab === "book" ? "text-[#C9A96E]" : "text-[var(--tg-hint,#9A968E)]"
          )}
        >
          <Scissors className="w-4 h-4" />
          <span>Запись</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("my")}
          className={cn(
            "flex flex-col items-center justify-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] cursor-pointer",
            tab === "my" ? "text-[#C9A96E]" : "text-[var(--tg-hint,#9A968E)]"
          )}
        >
          <CalendarCheck className="w-4 h-4" />
          <span>Мои записи</span>
        </button>
        <button
          type="button"
          onClick={() => setTab("club")}
          className={cn(
            "flex flex-col items-center justify-center gap-1 font-mono text-[9px] uppercase tracking-[0.12em] cursor-pointer",
            tab === "club" ? "text-[#C9A96E]" : "text-[var(--tg-hint,#9A968E)]"
          )}
        >
          <MapPin className="w-4 h-4" />
          <span>Клуб</span>
        </button>
      </nav>

      {/* Reschedule modal */}
      {reschedTarget ? (
        <div className="fixed inset-0 z-40 bg-black/75 flex items-end sm:items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#111114] border border-white/[0.14] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <div className="font-mono text-[10px] uppercase text-[#C9A96E]">
                  ПЕРЕНОС ЗАПИСИ
                </div>
                <div className="font-serif text-xl">{reschedTarget.service.name}</div>
              </div>
              <button
                type="button"
                onClick={() => setReschedTarget(null)}
                className="text-[#9A968E] cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {dates.slice(0, 10).map((d) => (
                <button
                  key={d.iso}
                  type="button"
                  onClick={() => setReschedDate(d.iso)}
                  className={cn(
                    "shrink-0 w-14 py-2 border text-center cursor-pointer",
                    reschedDate === d.iso
                      ? "border-[#C9A96E] bg-[#C9A96E] text-[#09090B]"
                      : "border-white/[0.12] bg-[#18181C]"
                  )}
                >
                  <div className="font-mono text-[9px]">{d.dayShort}</div>
                  <div className="font-mono text-sm">{d.dayNum}</div>
                </button>
              ))}
            </div>

            {reschedLoading ? (
              <div className="text-xs text-[#9A968E]">Загрузка слотов...</div>
            ) : (
              <div className="grid grid-cols-3 gap-1.5 max-h-40 overflow-y-auto">
                {reschedSlots
                  .filter((s) => s.available)
                  .map((s) => (
                    <button
                      key={s.time}
                      type="button"
                      onClick={() => setReschedTime(s.time)}
                      className={cn(
                        "h-9 font-mono text-xs border cursor-pointer",
                        reschedTime === s.time
                          ? "border-[#C9A96E] bg-[#C9A96E] text-[#09090B]"
                          : "border-white/[0.12] bg-[#18181C]"
                      )}
                    >
                      {s.time}
                    </button>
                  ))}
              </div>
            )}

            {reschedError ? (
              <div className="border border-red-500/40 bg-red-500/10 p-2.5 text-xs text-red-200">
                {reschedError}
              </div>
            ) : null}

            <button
              type="button"
              disabled={!reschedTime || reschedBusy}
              onClick={handleRescheduleSubmit}
              className="w-full h-11 bg-[#C9A96E] text-[#09090B] font-mono text-[11px] uppercase font-medium cursor-pointer disabled:opacity-50"
            >
              {reschedBusy ? "Сохранение..." : "Перенести"}
            </button>
          </div>
        </div>
      ) : null}
    </div>
  );
}
