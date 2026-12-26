import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, ArrowUpRight, Calendar, Clock, Star } from "lucide-react";
import { BarberPortfolioLightbox } from "@/components/barbers/BarberPortfolioLightbox";
import { MagneticButton } from "@/components/ui/MagneticButton";
import {
  getActiveBarbers,
  getActiveServices,
  getBarberBySlug,
  getPublishedReviews,
} from "@/lib/catalog";
import { getAvailableSlotsForBarber } from "@/lib/slots";
import {
  formatDuration,
  formatPrice,
  formatYears,
  getUpcomingDates,
} from "@/lib/utils";

export const revalidate = 60;

export async function generateStaticParams() {
  const barbers = await getActiveBarbers();
  return barbers.map((b) => ({ slug: b.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const barber = await getBarberBySlug(slug);
  if (!barber) {
    return { title: "Мастер не найден" };
  }
  return {
    title: `${barber.name} — ${barber.grade}`,
    description: `${barber.bio} Онлайн-запись к мастеру ${barber.name} в KROM Barbershop.`,
  };
}

export default async function BarberDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const barber = await getBarberBySlug(slug);

  if (!barber) {
    notFound();
  }

  const [allServices, barberReviews] = await Promise.all([
    getActiveServices(),
    getPublishedReviews(barber.id),
  ]);

  const barberServices = allServices.filter((s) =>
    barber.serviceIds.includes(s.id)
  );
  const upcoming = getUpcomingDates(7);
  const loadedDays = await Promise.all(
    upcoming.map(async (day) => {
      const res = await getAvailableSlotsForBarber({
        barberId: barber.id,
        durationMin: 60,
        dateIso: day.iso,
      }).catch(() => ({ isDayOff: true, slots: [] }));
      return {
        ...day,
        slots: res.slots.filter((s) => s.available).slice(0, 6),
      };
    })
  );
  const slotGroups = loadedDays.filter((g) => g.slots.length > 0).slice(0, 3);

  return (
    <div className="min-h-screen bg-[#09090B] pt-28 pb-24 sm:pt-32 sm:pb-32">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12 space-y-20 sm:space-y-24">
        {/* Навигация назад */}
        <div>
          <Link
            href="/barbers"
            className="inline-flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-[#9A968E] hover:text-[#C9A96E] transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Ко всем мастерам</span>
          </Link>
        </div>

        {/* Hero мастера */}
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          <div className="lg:col-span-5">
            <div className="relative aspect-[3/4] w-full overflow-hidden border border-white/[0.12] bg-[#111114]">
              <Image
                src={barber.photoUrl}
                alt={`${barber.name} — ${barber.grade}`}
                fill
                priority
                sizes="(max-width: 1024px) 100vw, 520px"
                className="object-cover object-top"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/60 via-transparent to-transparent" />
            </div>
          </div>

          <div className="lg:col-span-7 space-y-8 lg:pt-4">
            <div className="space-y-4 border-b border-white/[0.1] pb-8">
              <div className="flex flex-wrap items-center gap-4 font-mono text-[11px] uppercase tracking-[0.2em]">
                <span className="text-[#C9A96E]">{barber.grade}</span>
                <span className="h-3 w-px bg-white/20" />
                <span className="text-[#9A968E]">
                  Стаж {formatYears(barber.experienceYears)}
                </span>
                <span className="h-3 w-px bg-white/20" />
                <span className="inline-flex items-center gap-1 text-[#F3EFE6]">
                  <Star className="w-3.5 h-3.5 fill-[#C9A96E] text-[#C9A96E]" />
                  {barber.ratingAvg.toFixed(2)} ({barber.reviewsCount})
                </span>
              </div>

              <h1 className="font-serif text-5xl sm:text-6xl lg:text-7xl font-normal leading-[0.95] text-[#F3EFE6]">
                {barber.firstName}{" "}
                <em className="italic font-light text-[#C9A96E]">
                  {barber.lastName}
                </em>
              </h1>
            </div>

            <p className="text-base sm:text-lg leading-relaxed text-[#F3EFE6]/82 max-w-2xl">
              {barber.bio}
            </p>

            <blockquote className="border-l border-[#C9A96E] pl-5 font-serif italic text-2xl sm:text-[28px] leading-snug text-[#F3EFE6]">
              «{barber.approachQuote}»
            </blockquote>

            <div className="space-y-3">
              <div className="font-mono text-[10px] uppercase tracking-[0.22em] text-[#9A968E]">
                Специализации
              </div>
              <div className="flex flex-wrap gap-2">
                {barber.specialties.map((tag) => (
                  <span
                    key={tag}
                    className="border border-white/15 bg-[#111114] px-3.5 py-2 font-mono text-[11px] uppercase tracking-[0.14em] text-[#F3EFE6]/85"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-5 pt-4">
              <MagneticButton
                href={`/booking?barber=${barber.slug}`}
                size="lg"
                cursorLabel="BOOK"
              >
                <span>Записаться к мастеру</span>
                <ArrowUpRight className="w-4 h-4" />
              </MagneticButton>
              <div className="flex items-center gap-2 font-mono text-xs text-[#9A968E]">
                <Clock className="w-4 h-4 text-[#C9A96E]" />
                <span>Ближайшее окно:</span>
                <span className="text-[#F3EFE6]">{barber.nextSlotLabel}</span>
              </div>
            </div>
          </div>
        </section>

        {/* Галерея работ со слайдером и полноэкранным просмотром */}
        <section className="space-y-8 border-t border-white/[0.1] pt-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
                01 / ПОРТФОЛИО
              </div>
              <h2 className="font-serif text-4xl sm:text-5xl text-[#F3EFE6]">
                Избранные работы
              </h2>
            </div>
            <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-[#9A968E]">
              Кликните «Увеличить» для полноэкранного просмотра
            </p>
          </div>

          <BarberPortfolioLightbox
            barberName={barber.name}
            items={barber.portfolio}
          />
        </section>

        {/* Ближайшие свободные слоты */}
        <section className="space-y-8 border-t border-white/[0.1] pt-16">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
              02 / РАСПИСАНИЕ
            </div>
            <h2 className="font-serif text-4xl sm:text-5xl text-[#F3EFE6]">
              Ближайшие свободные слоты
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {slotGroups.map((group) => (
              <div
                key={group.iso}
                className="border border-white/[0.1] bg-[#0F0F12] p-6 space-y-5"
              >
                <div className="flex items-center justify-between border-b border-white/[0.08] pb-3">
                  <span className="inline-flex items-center gap-2 font-serif text-2xl text-[#F3EFE6]">
                    <Calendar className="w-4 h-4 text-[#C9A96E]" />
                    {group.label}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.18em] text-[#9A968E]">
                    {group.dayShort}
                  </span>
                </div>
                <div className="grid grid-cols-3 gap-2">
                  {group.slots.map((slot) => (
                    <Link
                      key={slot.iso}
                      href={`/booking?barber=${barber.slug}&date=${group.iso}&time=${slot.time}`}
                      className="text-center border border-white/15 py-2.5 font-mono text-xs text-[#F3EFE6] hover:border-[#C9A96E] hover:bg-[#C9A96E] hover:text-[#09090B] transition-colors"
                    >
                      {slot.time}
                    </Link>
                  ))}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Услуги и цены мастера */}
        <section className="space-y-8 border-t border-white/[0.1] pt-16">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
              03 / ПРАЙС МАСТЕРА
            </div>
            <h2 className="font-serif text-4xl sm:text-5xl text-[#F3EFE6]">
              Услуги {barber.firstName}а
            </h2>
          </div>

          <div className="border-t border-white/[0.12] divide-y divide-white/[0.09]">
            {barberServices.map((srv) => (
              <div
                key={srv.id}
                className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center py-6 hover:bg-white/[0.02] px-3 -mx-3 transition-colors"
              >
                <div className="md:col-span-6 space-y-1">
                  <h3 className="font-serif text-2xl text-[#F3EFE6]">
                    {srv.name}
                  </h3>
                  <p className="text-sm text-[#9A968E]">{srv.description}</p>
                </div>
                <div className="md:col-span-2 font-mono text-xs text-[#9A968E]">
                  {formatDuration(srv.durationMin)}
                </div>
                <div className="md:col-span-2 font-mono text-lg text-[#F3EFE6] md:text-right">
                  {formatPrice(srv.priceUzs)}
                </div>
                <div className="md:col-span-2 flex md:justify-end">
                  <Link
                    href={`/booking?barber=${barber.slug}&service=${srv.slug}`}
                    className="inline-flex items-center gap-1.5 border border-[#C9A96E]/55 px-4 py-2 font-mono text-[10px] uppercase tracking-[0.16em] text-[#C9A96E] hover:bg-[#C9A96E] hover:text-[#09090B] transition-colors"
                  >
                    <span>Выбрать</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Отзывы именно об этом мастере */}
        <section className="space-y-8 border-t border-white/[0.1] pt-16">
          <div>
            <div className="font-mono text-[11px] uppercase tracking-[0.22em] text-[#C9A96E] mb-2">
              04 / ОБРАТНАЯ СВЯЗЬ
            </div>
            <h2 className="font-serif text-4xl sm:text-5xl text-[#F3EFE6]">
              Отзывы клиентов
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {barberReviews.map((review) => (
              <article
                key={review.id}
                className="border border-white/[0.1] bg-[#0F0F12] p-7 space-y-5"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1">
                    {Array.from({ length: review.rating }).map((_, idx) => (
                      <Star
                        key={idx}
                        className="w-3.5 h-3.5 fill-[#C9A96E] text-[#C9A96E]"
                      />
                    ))}
                  </div>
                  <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#9A968E]">
                    {review.dateLabel}
                  </span>
                </div>
                <p className="font-serif text-xl leading-relaxed text-[#F3EFE6]/90">
                  «{review.comment}»
                </p>
                <div className="pt-4 border-t border-white/[0.08] flex items-center justify-between text-xs">
                  <span className="font-medium text-[#F3EFE6]">
                    {review.authorName}
                  </span>
                  <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-[#9A968E]">
                    {review.serviceName}
                  </span>
                </div>
                {review.adminReply ? (
                  <div className="border-l border-[#C9A96E]/60 bg-white/[0.02] pl-4 py-2.5 text-xs text-[#9A968E]">
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#C9A96E] block mb-1">
                      Ответ клуба
                    </span>
                    {review.adminReply}
                  </div>
                ) : null}
              </article>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
