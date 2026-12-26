"use client";

import { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { z } from "zod";
import {
  ArrowLeft,
  ArrowRight,
  Calendar,
  Check,
  Clock,
  Scissors,
  Send,
  Star,
  User,
} from "lucide-react";
import {
  BARBERS,
  CLUB_INFO,
  SERVICE_CATEGORIES,
  SERVICES,
} from "@/data/mock-data";
import {
  cn,
  formatDuration,
  formatPhoneInput,
  formatPrice,
  generateBookingToken,
  generateMockSlots,
  getUpcomingDates,
} from "@/lib/utils";
import type { ServiceCategory } from "@/types/barbershop";

const clientSchema = z.object({
  clientName: z
    .string()
    .trim()
    .min(2, "Укажите имя (минимум 2 символа)"),
  clientPhone: z
    .string()
    .refine(
      (v) => v.replace(/\D/g, "").length === 12,
      "Введите корректный номер телефона (+998 ...)"
    ),
  clientComment: z.string().max(400).optional(),
});

const STEPS = [
  { num: 1, title: "Услуга" },
  { num: 2, title: "Мастер" },
  { num: 3, title: "Дата и время" },
  { num: 4, title: "Контакты" },
  { num: 5, title: "Готово" },
];

export function BookingWizard() {
  const searchParams = useSearchParams();
  const initialBarberSlug = searchParams.get("barber") || "";
  const initialServiceSlug = searchParams.get("service") || "";
  const initialDate = searchParams.get("date") || "";
  const initialTime = searchParams.get("time") || "";

  const dates = useMemo(() => getUpcomingDates(14), []);

  const matchedService = SERVICES.find((s) => s.slug === initialServiceSlug);
  const matchedBarber = BARBERS.find((b) => b.slug === initialBarberSlug);

  const [step, setStep] = useState<number>(() => {
    if (matchedService && matchedBarber && initialTime) return 4;
    if (matchedService && matchedBarber) return 3;
    if (matchedService) return 2;
    return 1;
  });

  const [categoryFilter, setCategoryFilter] = useState<ServiceCategory | "all">(
    matchedService?.category || "all"
  );
  const [serviceSlug, setServiceSlug] = useState<string>(
    matchedService?.slug || ""
  );
  const [barberSlug, setBarberSlug] = useState<string>(
    matchedBarber?.slug || ""
  );
  const [dateIso, setDateIso] = useState<string>(
    dates.some((d) => d.iso === initialDate) ? initialDate : dates[0].iso
  );
  const [timeSlot, setTimeSlot] = useState<string>(initialTime);
  const [clientName, setClientName] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [clientComment, setClientComment] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [bookingToken, setBookingToken] = useState<string>("");

  const selectedService = SERVICES.find((s) => s.slug === serviceSlug) || null;
  const selectedBarber =
    barberSlug === "any"
      ? null
      : BARBERS.find((b) => b.slug === barberSlug) || null;

  const availableBarbers = useMemo(() => {
    if (!selectedService) return BARBERS;
    return BARBERS.filter((b) => b.serviceIds.includes(selectedService.id));
  }, [selectedService]);

  const slots = useMemo(
    () =>
      generateMockSlots(
        selectedBarber,
        dateIso,
        selectedService?.durationMin || 60
      ),
    [selectedBarber, dateIso, selectedService]
  );

  const slotGroups = useMemo(
    () => ({
      morning: slots.filter((s) => s.period === "morning"),
      day: slots.filter((s) => s.period === "day"),
      evening: slots.filter((s) => s.period === "evening"),
    }),
    [slots]
  );

  const selectedDateMeta = dates.find((d) => d.iso === dateIso) || dates[0];

  const handleConfirm = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = clientSchema.safeParse({
      clientName,
      clientPhone,
      clientComment,
    });
    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      parsed.error.issues.forEach((issue) => {
        const key = String(issue.path[0] || "form");
        nextErrors[key] = issue.message;
      });
      setErrors(nextErrors);
      return;
    }
    setErrors({});
    setBookingToken(generateBookingToken());
    setStep(5);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const handleReset = () => {
    setStep(1);
    setServiceSlug("");
    setBarberSlug("");
    setTimeSlot("");
    setClientName("");
    setClientPhone("");
    setClientComment("");
    setBookingToken("");
    setErrors({});
  };

  const tgDeepLink = `https://t.me/${CLUB_INFO.telegramBotUsername}?start=booking_${bookingToken}`;

  return (
    <div className="space-y-10">
      {/* Индикатор шагов */}
      <ol className="grid grid-cols-5 border border-white/[0.1] bg-[#0F0F12]">
        {STEPS.map((item) => {
          const isCurrent = step === item.num;
          const isDone = step > item.num;
          const canJump = isDone && step < 5;
          return (
            <li
              key={item.num}
              className={cn(
                "border-r last:border-r-0 border-white/[0.1] transition-colors",
                isCurrent && "bg-[#C9A96E]/12"
              )}
            >
              <button
                type="button"
                disabled={!canJump}
                onClick={() => canJump && setStep(item.num)}
                className={cn(
                  "w-full px-3 sm:px-5 py-4 text-left flex items-center gap-2.5",
                  canJump ? "cursor-pointer" : "cursor-default"
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center font-mono text-[10px] border",
                    isCurrent && "border-[#C9A96E] text-[#C9A96E]",
                    isDone && "border-[#C9A96E] bg-[#C9A96E] text-[#09090B]",
                    !isCurrent && !isDone && "border-white/20 text-[#9A968E]"
                  )}
                >
                  {isDone ? <Check className="w-3.5 h-3.5" /> : item.num}
                </span>
                <span
                  className={cn(
                    "hidden sm:inline font-mono text-[10px] uppercase tracking-[0.16em] truncate",
                    isCurrent || isDone ? "text-[#F3EFE6]" : "text-[#9A968E]"
                  )}
                >
                  {item.title}
                </span>
              </button>
            </li>
          );
        })}
      </ol>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-start">
        {/* Левая рабочая область шагов */}
        <div className="lg:col-span-8">
          <AnimatePresence mode="wait">
            {/* ШАГ 1: Выбор услуги */}
            {step === 1 ? (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className={cn(
                      "px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.16em] border transition-colors",
                      categoryFilter === "all"
                        ? "bg-[#C9A96E] border-[#C9A96E] text-[#09090B]"
                        : "border-white/15 text-[#F3EFE6]/75 hover:border-white/35"
                    )}
                  >
                    Все
                  </button>
                  {SERVICE_CATEGORIES.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategoryFilter(cat.id)}
                      className={cn(
                        "px-3.5 py-2 font-mono text-[10px] uppercase tracking-[0.16em] border transition-colors",
                        categoryFilter === cat.id
                          ? "bg-[#C9A96E] border-[#C9A96E] text-[#09090B]"
                          : "border-white/15 text-[#F3EFE6]/75 hover:border-white/35"
                      )}
                    >
                      {cat.label}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 gap-3">
                  {SERVICES.filter(
                    (s) =>
                      categoryFilter === "all" || s.category === categoryFilter
                  ).map((srv) => {
                    const selected = srv.slug === serviceSlug;
                    return (
                      <button
                        key={srv.id}
                        type="button"
                        onClick={() => {
                          setServiceSlug(srv.slug);
                          setStep(2);
                        }}
                        className={cn(
                          "group text-left border p-5 sm:p-6 transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-4",
                          selected
                            ? "border-[#C9A96E] bg-[#C9A96E]/[0.08]"
                            : "border-white/[0.1] bg-[#0F0F12] hover:border-white/30"
                        )}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2.5">
                            <span className="font-serif text-2xl text-[#F3EFE6] group-hover:text-[#C9A96E] transition-colors">
                              {srv.name}
                            </span>
                            {srv.isPopular ? (
                              <span className="border border-[#C9A96E]/40 px-2 py-0.5 font-mono text-[9px] uppercase tracking-[0.16em] text-[#C9A96E]">
                                Хит
                              </span>
                            ) : null}
                          </div>
                          <p className="text-sm text-[#9A968E] max-w-xl">
                            {srv.description}
                          </p>
                        </div>

                        <div className="flex sm:flex-col items-center sm:items-end justify-between gap-1 shrink-0">
                          <span className="font-mono text-lg text-[#F3EFE6]">
                            {formatPrice(srv.priceUzs)}
                          </span>
                          <span className="font-mono text-[11px] text-[#9A968E]">
                            {formatDuration(srv.durationMin)}
                          </span>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </motion.div>
            ) : null}

            {/* ШАГ 2: Выбор мастера */}
            {step === 2 ? (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="space-y-6"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <button
                    type="button"
                    onClick={() => {
                      setBarberSlug("any");
                      setTimeSlot("");
                      setStep(3);
                    }}
                    className={cn(
                      "sm:col-span-2 text-left border p-5 sm:p-6 transition-all flex items-center justify-between gap-4",
                      barberSlug === "any"
                        ? "border-[#C9A96E] bg-[#C9A96E]/[0.08]"
                        : "border-white/[0.12] bg-[#0F0F12] hover:border-[#C9A96E]/55"
                    )}
                  >
                    <div className="space-y-1">
                      <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#C9A96E]">
                        Ближайшее окно
                      </div>
                      <div className="font-serif text-2xl text-[#F3EFE6]">
                        Любой доступный мастер
                      </div>
                      <p className="text-xs text-[#9A968E]">
                        Покажем все свободные слоты среди барберов, выполняющих
                        выбранную услугу
                      </p>
                    </div>
                    <ArrowRight className="w-5 h-5 text-[#C9A96E] shrink-0" />
                  </button>

                  {availableBarbers.map((b) => {
                    const selected = barberSlug === b.slug;
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => {
                          setBarberSlug(b.slug);
                          setTimeSlot("");
                          setStep(3);
                        }}
                        className={cn(
                          "group text-left border p-4 transition-all flex items-center gap-4",
                          selected
                            ? "border-[#C9A96E] bg-[#C9A96E]/[0.08]"
                            : "border-white/[0.1] bg-[#0F0F12] hover:border-white/35"
                        )}
                      >
                        <div className="relative h-24 w-20 shrink-0 overflow-hidden bg-[#18181C]">
                          <Image
                            src={b.photoUrl}
                            alt={b.name}
                            fill
                            sizes="80px"
                            className="object-cover object-top"
                          />
                        </div>
                        <div className="min-w-0 space-y-1.5">
                          <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#C9A96E]">
                            {b.grade}
                          </div>
                          <div className="font-serif text-2xl text-[#F3EFE6] truncate">
                            {b.name}
                          </div>
                          <div className="flex items-center gap-3 font-mono text-[10px] text-[#9A968E]">
                            <span className="inline-flex items-center gap-1 text-[#F3EFE6]">
                              <Star className="w-3 h-3 fill-[#C9A96E] text-[#C9A96E]" />
                              {b.ratingAvg.toFixed(2)}
                            </span>
                            <span>{b.nextSlotLabel}</span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#9A968E] hover:text-[#F3EFE6]"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Назад к услугам</span>
                </button>
              </motion.div>
            ) : null}

            {/* ШАГ 3: Дата и слоты */}
            {step === 3 ? (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="space-y-8"
              >
                <div className="space-y-3">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
                    Выберите дату
                  </div>
                  <div className="flex gap-2.5 overflow-x-auto pb-2">
                    {dates.map((d) => {
                      const active = d.iso === dateIso;
                      return (
                        <button
                          key={d.iso}
                          type="button"
                          onClick={() => {
                            setDateIso(d.iso);
                            setTimeSlot("");
                          }}
                          className={cn(
                            "shrink-0 w-[72px] border py-3 text-center transition-colors",
                            active
                              ? "border-[#C9A96E] bg-[#C9A96E] text-[#09090B]"
                              : "border-white/15 bg-[#0F0F12] text-[#F3EFE6] hover:border-white/35"
                          )}
                        >
                          <div
                            className={cn(
                              "font-mono text-[9px] uppercase tracking-[0.14em]",
                              active ? "text-[#09090B]/70" : "text-[#9A968E]"
                            )}
                          >
                            {d.dayShort}
                          </div>
                          <div className="font-serif text-2xl leading-tight my-0.5">
                            {d.dayNum}
                          </div>
                          <div
                            className={cn(
                              "font-mono text-[9px] uppercase",
                              active ? "text-[#09090B]/70" : "text-[#9A968E]"
                            )}
                          >
                            {d.monthShort}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {slots.length === 0 ? (
                  <div className="border border-white/10 bg-[#0F0F12] p-10 text-center space-y-2">
                    <p className="font-serif text-2xl text-[#F3EFE6]">
                      В этот день у мастера выходной
                    </p>
                    <p className="text-sm text-[#9A968E]">
                      Выберите соседнюю дату или переключитесь на «Любого
                      доступного мастера».
                    </p>
                  </div>
                ) : (
                  <div className="space-y-6">
                    {(
                      [
                        { key: "morning", label: "Утро" },
                        { key: "day", label: "День" },
                        { key: "evening", label: "Вечер" },
                      ] as const
                    ).map((period) => {
                      const items = slotGroups[period.key];
                      if (items.length === 0) return null;
                      return (
                        <div key={period.key} className="space-y-3">
                          <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
                            {period.label}
                          </div>
                          <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-2.5">
                            {items.map((slot) => {
                              const active = timeSlot === slot.time;
                              return (
                                <button
                                  key={slot.iso}
                                  type="button"
                                  disabled={!slot.available}
                                  onClick={() => setTimeSlot(slot.time)}
                                  className={cn(
                                    "py-3 border font-mono text-xs transition-colors",
                                    !slot.available &&
                                      "border-white/[0.06] text-white/20 line-through cursor-not-allowed",
                                    slot.available &&
                                      !active &&
                                      "border-white/15 bg-[#0F0F12] text-[#F3EFE6] hover:border-[#C9A96E]",
                                    active &&
                                      "border-[#C9A96E] bg-[#C9A96E] text-[#09090B]"
                                  )}
                                >
                                  {slot.time}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setStep(2)}
                    className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#9A968E] hover:text-[#F3EFE6]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Назад к мастерам</span>
                  </button>
                  <button
                    type="button"
                    disabled={!timeSlot}
                    onClick={() => setStep(4)}
                    className="inline-flex items-center gap-2 bg-[#C9A96E] px-7 py-3.5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#09090B] hover:bg-[#E0C794] disabled:opacity-40 disabled:pointer-events-none transition-colors"
                  >
                    <span>Продолжить</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                </div>
              </motion.div>
            ) : null}

            {/* ШАГ 4: Данные клиента */}
            {step === 4 ? (
              <motion.form
                key="step-4"
                onSubmit={handleConfirm}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.25 }}
                className="border border-white/[0.1] bg-[#0F0F12] p-6 sm:p-9 space-y-6"
              >
                <div className="space-y-1">
                  <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#C9A96E]">
                    Контактные данные
                  </div>
                  <h2 className="font-serif text-3xl text-[#F3EFE6]">
                    Завершите бронирование
                  </h2>
                  <p className="text-sm text-[#9A968E]">
                    На этапе 1 форма работает в интерактивном демо-режиме. На
                    этапе 3 подключим сохранение в Neon PostgreSQL с защитой{" "}
                    <code className="font-mono text-xs text-[#F3EFE6]/80">
                      btree_gist
                    </code>
                    .
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
                  <label className="space-y-2 block">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                      Ваше имя *
                    </span>
                    <input
                      type="text"
                      value={clientName}
                      onChange={(e) => setClientName(e.target.value)}
                      placeholder="Александр"
                      className="w-full bg-[#16161B] border border-white/15 px-4 py-3.5 text-sm text-[#F3EFE6] placeholder:text-white/25 focus:border-[#C9A96E] outline-none"
                    />
                    {errors.clientName ? (
                      <span className="text-xs text-red-400">
                        {errors.clientName}
                      </span>
                    ) : null}
                  </label>

                  <label className="space-y-2 block">
                    <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                      Телефон *
                    </span>
                    <input
                      type="tel"
                      value={clientPhone}
                      onChange={(e) =>
                        setClientPhone(formatPhoneInput(e.target.value))
                      }
                      placeholder="+998 (90) 123-45-67"
                      className="w-full bg-[#16161B] border border-white/15 px-4 py-3.5 font-mono text-sm text-[#F3EFE6] placeholder:text-white/25 focus:border-[#C9A96E] outline-none"
                    />
                    {errors.clientPhone ? (
                      <span className="text-xs text-red-400">
                        {errors.clientPhone}
                      </span>
                    ) : null}
                  </label>
                </div>

                <label className="space-y-2 block">
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                    Пожелание к визиту (необязательно)
                  </span>
                  <textarea
                    rows={3}
                    value={clientComment}
                    onChange={(e) => setClientComment(e.target.value)}
                    placeholder="Например: предпочитаю эспрессо без сахара, хотелось бы сохранить длину сверху"
                    className="w-full bg-[#16161B] border border-white/15 px-4 py-3.5 text-sm text-[#F3EFE6] placeholder:text-white/25 focus:border-[#C9A96E] outline-none resize-none"
                  />
                </label>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/[0.08]">
                  <button
                    type="button"
                    onClick={() => setStep(3)}
                    className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.18em] text-[#9A968E] hover:text-[#F3EFE6]"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>Назад к выбору времени</span>
                  </button>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 bg-[#C9A96E] px-8 py-4 font-mono text-xs uppercase tracking-[0.18em] text-[#09090B] hover:bg-[#E0C794] transition-colors"
                  >
                    <span>Подтвердить запись</span>
                    <Check className="w-4 h-4" />
                  </button>
                </div>
              </motion.form>
            ) : null}

            {/* ШАГ 5: Подтверждение + deep link Telegram */}
            {step === 5 ? (
              <motion.div
                key="step-5"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="border border-[#C9A96E]/45 bg-[#0F0F12] p-8 sm:p-12 space-y-8"
              >
                <div className="flex items-center gap-4">
                  <div className="flex h-14 w-14 items-center justify-center border border-[#C9A96E] bg-[#C9A96E]/15 text-[#C9A96E]">
                    <Check className="w-7 h-7" />
                  </div>
                  <div>
                    <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E]">
                      Бронь #{bookingToken}
                    </div>
                    <h2 className="font-serif text-3xl sm:text-4xl text-[#F3EFE6]">
                      Ждём вас, {clientName}
                    </h2>
                  </div>
                </div>

                <p className="text-sm sm:text-base text-[#9A968E] leading-relaxed max-w-xl">
                  Запись сформирована на{" "}
                  <span className="text-[#F3EFE6]">
                    {selectedDateMeta.label} в {timeSlot}
                  </span>
                  . Подключите Telegram-бота, чтобы получать напоминания за 24
                  часа и за 1 час, а также переносить визит в один клик.
                </p>

                <div className="flex flex-col sm:flex-row gap-3 pt-2">
                  <a
                    href={tgDeepLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-2.5 bg-[#C9A96E] px-7 py-4 font-mono text-xs uppercase tracking-[0.18em] text-[#09090B] hover:bg-[#E0C794] transition-colors"
                  >
                    <Send className="w-4 h-4" />
                    <span>Получать напоминания в Telegram</span>
                  </a>
                  <button
                    type="button"
                    onClick={handleReset}
                    className="inline-flex items-center justify-center border border-white/20 px-6 py-4 font-mono text-xs uppercase tracking-[0.18em] text-[#F3EFE6] hover:border-[#C9A96E]"
                  >
                    Создать ещё запись
                  </button>
                </div>

                <div className="font-mono text-[11px] text-[#9A968E] break-all border-t border-white/[0.08] pt-5">
                  Deep link: <span className="text-[#C9A96E]">{tgDeepLink}</span>
                </div>
              </motion.div>
            ) : null}
          </AnimatePresence>
        </div>

        {/* Правая боковая панель — резюме визита */}
        <aside className="lg:col-span-4 border border-white/[0.1] bg-[#0F0F12] p-6 sm:p-7 space-y-6 lg:sticky lg:top-28">
          <div className="flex items-center justify-between border-b border-white/[0.08] pb-4">
            <span className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E]">
              Ваш визит
            </span>
            <span className="font-mono text-[10px] text-[#9A968E]">
              KROM CLUB
            </span>
          </div>

          <div className="space-y-5 text-sm">
            <div className="flex items-start gap-3">
              <Scissors className="w-4 h-4 text-[#C9A96E] shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Услуга
                </div>
                <div className="text-[#F3EFE6] mt-0.5">
                  {selectedService ? selectedService.name : "Не выбрана"}
                </div>
                {selectedService ? (
                  <div className="font-mono text-xs text-[#9A968E] mt-0.5">
                    {formatDuration(selectedService.durationMin)}
                  </div>
                ) : null}
              </div>
            </div>

            <div className="flex items-start gap-3">
              <User className="w-4 h-4 text-[#C9A96E] shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Мастер
                </div>
                <div className="text-[#F3EFE6] mt-0.5">
                  {selectedBarber
                    ? selectedBarber.name
                    : barberSlug === "any"
                      ? "Любой доступный мастер"
                      : "Не выбран"}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Calendar className="w-4 h-4 text-[#C9A96E] shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Дата и время
                </div>
                <div className="text-[#F3EFE6] mt-0.5">
                  {timeSlot
                    ? `${selectedDateMeta.label}, ${timeSlot}`
                    : selectedDateMeta.label}
                </div>
              </div>
            </div>

            <div className="flex items-start gap-3">
              <Clock className="w-4 h-4 text-[#C9A96E] shrink-0 mt-0.5" />
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                  Локация
                </div>
                <div className="text-[#F3EFE6]/85 mt-0.5">
                  {CLUB_INFO.address}
                </div>
              </div>
            </div>
          </div>

          <div className="border-t border-white/[0.1] pt-5 flex items-baseline justify-between">
            <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-[#9A968E]">
              К оплате в клубе
            </span>
            <span className="font-serif text-3xl text-[#C9A96E]">
              {selectedService ? formatPrice(selectedService.priceUzs) : "—"}
            </span>
          </div>

          <div className="pt-1 text-center">
            <Link
              href="/services"
              className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E] hover:text-[#F3EFE6]"
            >
              Посмотреть подробное описание услуг
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
