import type { Metadata } from "next";
import { ServicesCatalog } from "@/components/services/ServicesCatalog";
import { CLUB_INFO } from "@/data/mock-data";
import { getActiveServices } from "@/lib/catalog";

export const revalidate = 60;

export const metadata: Metadata = {
  title: "Услуги и цены",
  description:
    "Полный каталог услуг KROM Barbershop: мужские стрижки, skin fade, королевское бритьё, комплексы и уход. Онлайн-запись с предвыбором услуги.",
};

export default async function ServicesPage() {
  const services = await getActiveServices();

  return (
    <div className="min-h-screen bg-[#09090B] pt-32 pb-24 sm:pt-36 sm:pb-32">
      <div className="mx-auto max-w-[1440px] px-5 sm:px-8 lg:px-12">
        <header className="border-b border-white/[0.1] pb-12 mb-12">
          <div className="font-mono text-[11px] uppercase tracking-[0.24em] text-[#C9A96E] mb-5">
            КАТАЛОГ УСЛУГ · {CLUB_INFO.name}
          </div>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-end">
            <h1 className="lg:col-span-8 font-serif text-5xl sm:text-6xl lg:text-7xl font-normal leading-[0.95] tracking-[-0.025em] text-[#F3EFE6]">
              Ритуалы и{" "}
              <em className="italic font-light text-[#C9A96E]">стоимость</em>
            </h1>
            <p className="lg:col-span-4 text-sm sm:text-base text-[#9A968E] leading-relaxed lg:text-right">
              В каждую услугу включены консультация по форме, мытьё головы,
              финишный стайлинг и напиток из бара.
            </p>
          </div>
        </header>

        <ServicesCatalog services={services} />
      </div>
    </div>
  );
}
