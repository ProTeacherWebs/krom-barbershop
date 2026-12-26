import { Suspense } from "react";
import type { Metadata } from "next";
import { BookingWizard } from "@/components/booking/BookingWizard";
import { getActiveBarbers, getActiveServices } from "@/lib/catalog";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Онлайн-запись",
  description:
    "Пошаговая онлайн-запись в KROM Barbershop: выбор услуги, мастера, даты и свободного слота с мгновенным подтверждением и напоминаниями в Telegram.",
};

function BookingFallback() {
  return (
    <div className="border border-white/[0.1] bg-[#0F0F12] p-12 text-center font-mono text-xs uppercase tracking-[0.2em] text-[#9A968E]">
      Загрузка формы записи...
    </div>
  );
}

export default async function BookingPage() {
  const [services, barbers] = await Promise.all([
    getActiveServices(),
    getActiveBarbers(),
  ]);

  return (
    <div className="min-h-screen bg-[#09090B] pt-32 pb-24 sm:pt-36 sm:pb-32">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <header className="border-b border-white/[0.1] pb-10 mb-10">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C9A96E] mb-4">
            ОНЛАЙН-БРОНИРОВАНИЕ · БЕЗ ЗВОНКОВ
          </div>
          <h1 className="font-serif text-5xl sm:text-6xl font-normal leading-[0.95] text-[#F3EFE6]">
            Запись на{" "}
            <em className="italic font-light text-[#C9A96E]">визит</em>
          </h1>
        </header>

        <Suspense fallback={<BookingFallback />}>
          <BookingWizard services={services} barbers={barbers} />
        </Suspense>
      </div>
    </div>
  );
}
