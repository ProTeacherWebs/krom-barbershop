import { HeroSection } from "@/components/home/HeroSection";
import { ManifestoSection } from "@/components/home/ManifestoSection";
import { ServicesPreviewSection } from "@/components/home/ServicesPreviewSection";
import { BarbersPreviewSection } from "@/components/home/BarbersPreviewSection";
import { AtmosphereSection } from "@/components/home/AtmosphereSection";
import { ReviewsSliderSection } from "@/components/home/ReviewsSliderSection";
import { ContactsCtaSection } from "@/components/home/ContactsCtaSection";

export default function HomePage() {
  return (
    <>
      <HeroSection />
      <ManifestoSection />
      <ServicesPreviewSection />
      <BarbersPreviewSection />
      <AtmosphereSection />
      <ReviewsSliderSection />
      <ContactsCtaSection />
    </>
  );
}
