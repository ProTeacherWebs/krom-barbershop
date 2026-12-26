import { HeroSection } from "@/components/home/HeroSection";
import { ManifestoSection } from "@/components/home/ManifestoSection";
import { ServicesPreviewSection } from "@/components/home/ServicesPreviewSection";
import { BarbersPreviewSection } from "@/components/home/BarbersPreviewSection";
import { AtmosphereSection } from "@/components/home/AtmosphereSection";
import { ReviewsSliderSection } from "@/components/home/ReviewsSliderSection";
import { ContactsCtaSection } from "@/components/home/ContactsCtaSection";
import {
  getActiveBarbers,
  getActiveServices,
  getPublishedReviews,
} from "@/lib/catalog";

export const revalidate = 60;

export default async function HomePage() {
  const [services, barbers, reviews] = await Promise.all([
    getActiveServices(),
    getActiveBarbers(),
    getPublishedReviews(),
  ]);

  const nearestBarber = barbers[3] ?? barbers[0];

  return (
    <>
      <HeroSection nearestBarber={nearestBarber} />
      <ManifestoSection />
      <ServicesPreviewSection services={services} />
      <BarbersPreviewSection barbers={barbers} />
      <AtmosphereSection />
      <ReviewsSliderSection reviews={reviews} />
      <ContactsCtaSection />
    </>
  );
}
