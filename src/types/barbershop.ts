export type ServiceCategory = "haircuts" | "beard" | "combos" | "care";

export interface ServiceCategoryMeta {
  id: ServiceCategory;
  label: string;
  shortLabel: string;
  description: string;
  index: string;
}

export interface ServiceItem {
  id: string;
  slug: string;
  name: string;
  category: ServiceCategory;
  description: string;
  durationMin: number;
  priceUzs: number;
  isPopular: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface PortfolioItem {
  id: string;
  imageUrl: string;
  caption: string;
  category: string;
  sortOrder: number;
}

export interface BarberProfile {
  id: string;
  slug: string;
  name: string;
  firstName: string;
  lastName: string;
  grade: string;
  gradeLevel: "brand" | "top" | "senior" | "master";
  experienceYears: number;
  bio: string;
  approachQuote: string;
  specialties: string[];
  photoUrl: string;
  sortOrder: number;
  isActive: boolean;
  ratingAvg: number;
  reviewsCount: number;
  nextSlotLabel: string;
  nextSlotDateOffset: number;
  nextSlotTime: string;
  serviceIds: string[];
  portfolio: PortfolioItem[];
  workingDays: number[]; // 0 = Sun, 1 = Mon, ... 6 = Sat
  workStart: string;
  workEnd: string;
}

export interface ReviewItem {
  id: string;
  barberId: string;
  barberSlug: string;
  barberName: string;
  authorName: string;
  rating: number;
  comment: string;
  serviceName: string;
  dateLabel: string;
  adminReply?: string;
  isPublished: boolean;
}

export interface TimeSlot {
  iso: string;
  time: string;
  period: "morning" | "day" | "evening";
  available: boolean;
}

export interface BookingDraft {
  serviceSlug: string;
  barberSlug: string; // "" or "any" for any available master
  date: string; // YYYY-MM-DD
  time: string; // HH:mm
  clientName: string;
  clientPhone: string;
  clientComment: string;
}

export interface ClubInfo {
  name: string;
  tagline: string;
  address: string;
  district: string;
  metro: string;
  hours: string;
  phone: string;
  phoneHref: string;
  email: string;
  telegramBotUsername: string;
  telegramBotUrl: string;
  instagramHandle: string;
  rating: string;
  reviewsTotal: number;
}
