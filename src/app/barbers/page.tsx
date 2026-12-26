import type { Metadata } from "next";
import { BarbersDirectory } from "@/components/barbers/BarbersDirectory";
import { getActiveBarbers } from "@/lib/catalog";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Мастера",
  description:
    "Команда барберов KROM Barbershop в Ташкенте. Фото, грейд, стаж, рейтинг, ближайшие свободные слоты и портфолио работ.",
};

function formatMastersCount(n: number): string {
  const m10 = n % 10;
  const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return `${n} МАСТЕР`;
  if (m10 >= 2 && m10 <= 4 && (m100 < 10 || m100 >= 20)) return `${n} МАСТЕРА`;
  return `${n} МАСТЕРОВ`;
}

export default async function BarbersPage() {
  const barbers = await getActiveBarbers();

  return (
    <div className="min-h-screen bg-[#09090B] pt-32 pb-24 sm:pt-36 sm:pb-32">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <header className="border-b border-white/[0.1] pb-12 mb-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C9A96E] mb-5">
            КОМАНДА КЛУБА · {formatMastersCount(barbers.length)}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <h1 className="lg:col-span-8 font-serif text-5xl sm:text-6xl lg:text-7xl font-normal leading-[0.95] tracking-[-0.025em] text-[#F3EFE6]">
              Мастера{" "}
              <em className="italic font-light text-[#C9A96E]">своего почерка</em>
            </h1>
            <p className="lg:col-span-4 text-sm sm:text-base text-[#9A968E] leading-relaxed lg:text-right">
              Откройте профиль барбера, чтобы посмотреть галерею работ, подход,
              живые отзывы и ближайшие свободные окна.
            </p>
          </div>
        </header>

        <BarbersDirectory barbers={barbers} />
      </div>
    </div>
  );
}
