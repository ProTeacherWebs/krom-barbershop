import "dotenv/config";
import bcrypt from "bcryptjs";
import {
  BookingSource,
  BookingStatus,
  ExceptionStatus,
  ExceptionType,
  GradeLevel,
  PrismaClient,
  Role,
  ServiceCategory,
} from "@prisma/client";
import { BARBERS, REVIEWS, SERVICES } from "../src/data/mock-data";

const prisma = new PrismaClient();

const CATEGORY_MAP: Record<string, ServiceCategory> = {
  haircuts: ServiceCategory.HAIRCUTS,
  beard: ServiceCategory.BEARD,
  combos: ServiceCategory.COMBOS,
  care: ServiceCategory.CARE,
};

const GRADE_MAP: Record<string, GradeLevel> = {
  brand: GradeLevel.BRAND,
  top: GradeLevel.TOP,
  senior: GradeLevel.SENIOR,
  master: GradeLevel.MASTER,
};

const BARBER_EMAILS: Record<string, string> = {
  "artem-volkov": "artem@krombarber.uz",
  "marat-safin": "marat@krombarber.uz",
  "dmitry-orlov": "dmitry@krombarber.uz",
  "timur-gromov": "timur@krombarber.uz",
  "rustam-alimov": "rustam@krombarber.uz",
  "sardor-karimov": "sardor@krombarber.uz",
  "ilkhom-nazarov": "ilkhom@krombarber.uz",
  "farrukh-rakhimov": "farrukh@krombarber.uz",
};

function tashkentDate(daysOffset: number, hour: number, minute: number): Date {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = now.getUTCMonth();
  const d = now.getUTCDate() + daysOffset;
  // Asia/Tashkent = UTC+5
  const utc = Date.UTC(y, m, d, hour - 5, minute, 0, 0);
  return new Date(utc);
}

function dateOnly(daysOffset: number): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + daysOffset)
  );
}

async function main() {
  console.log("Seeding KROM Barbershop database (Tashkent)...");

  const adminHash = await bcrypt.hash("AdminKrom2026!", 10);
  const barberHash = await bcrypt.hash("BarberKrom2026!", 10);

  // 1. Администратор
  await prisma.user.upsert({
    where: { email: "admin@krombarber.uz" },
    update: { name: "Администратор KROM", role: Role.ADMIN },
    create: {
      email: "admin@krombarber.uz",
      passwordHash: adminHash,
      role: Role.ADMIN,
      name: "Администратор KROM",
    },
  });

  // 2. Услуги (12 шт., цены в сумах)
  const serviceIdByMockId = new Map<string, string>();
  const serviceBySlug = new Map<string, { id: string; priceUzs: number; durationMin: number; name: string }>();

  for (const s of SERVICES) {
    const record = await prisma.service.upsert({
      where: { slug: s.slug },
      update: {
        name: s.name,
        category: CATEGORY_MAP[s.category],
        description: s.description,
        durationMin: s.durationMin,
        priceUzs: s.priceUzs,
        isPopular: s.isPopular,
        isActive: s.isActive,
        sortOrder: s.sortOrder,
      },
      create: {
        slug: s.slug,
        name: s.name,
        category: CATEGORY_MAP[s.category],
        description: s.description,
        durationMin: s.durationMin,
        priceUzs: s.priceUzs,
        isPopular: s.isPopular,
        isActive: s.isActive,
        sortOrder: s.sortOrder,
      },
    });
    serviceIdByMockId.set(s.id, record.id);
    serviceBySlug.set(s.slug, {
      id: record.id,
      priceUzs: record.priceUzs,
      durationMin: record.durationMin,
      name: record.name,
    });
  }

  // 3. Барберы, аккаунты, портфолио, связи услуг и расписание
  const barberIdByMockId = new Map<string, string>();
  const barberIdBySlug = new Map<string, string>();

  for (const b of BARBERS) {
    const barber = await prisma.barber.upsert({
      where: { slug: b.slug },
      update: {
        name: b.name,
        firstName: b.firstName,
        lastName: b.lastName,
        grade: b.grade,
        gradeLevel: GRADE_MAP[b.gradeLevel],
        experienceYears: b.experienceYears,
        bio: b.bio,
        approachQuote: b.approachQuote,
        specialties: b.specialties,
        photoUrl: b.photoUrl,
        sortOrder: b.sortOrder,
        isActive: b.isActive,
        ratingAvg: b.ratingAvg,
        reviewsCount: b.reviewsCount,
      },
      create: {
        slug: b.slug,
        name: b.name,
        firstName: b.firstName,
        lastName: b.lastName,
        grade: b.grade,
        gradeLevel: GRADE_MAP[b.gradeLevel],
        experienceYears: b.experienceYears,
        bio: b.bio,
        approachQuote: b.approachQuote,
        specialties: b.specialties,
        photoUrl: b.photoUrl,
        sortOrder: b.sortOrder,
        isActive: b.isActive,
        ratingAvg: b.ratingAvg,
        reviewsCount: b.reviewsCount,
      },
    });

    barberIdByMockId.set(b.id, barber.id);
    barberIdBySlug.set(b.slug, barber.id);

    // Аккаунт мастера
    const email = BARBER_EMAILS[b.slug];
    if (email) {
      await prisma.user.upsert({
        where: { email },
        update: { name: b.name, role: Role.BARBER, barberId: barber.id },
        create: {
          email,
          passwordHash: barberHash,
          role: Role.BARBER,
          name: b.name,
          barberId: barber.id,
        },
      });
    }

    // Портфолио (пересоздаём для идемпотентности)
    await prisma.barberPortfolioImage.deleteMany({ where: { barberId: barber.id } });
    await prisma.barberPortfolioImage.createMany({
      data: b.portfolio.map((p) => ({
        barberId: barber.id,
        imageUrl: p.imageUrl,
        caption: p.caption,
        category: p.category,
        sortOrder: p.sortOrder,
      })),
    });

    // Связь барбер ↔ услуги
    for (const mockServiceId of b.serviceIds) {
      const serviceId = serviceIdByMockId.get(mockServiceId);
      if (!serviceId) continue;
      await prisma.barberService.upsert({
        where: { barberId_serviceId: { barberId: barber.id, serviceId } },
        update: {},
        create: { barberId: barber.id, serviceId },
      });
    }

    // Регулярный график (0..6)
    for (let dow = 0; dow <= 6; dow++) {
      const isWorking = b.workingDays.includes(dow);
      await prisma.workingHours.upsert({
        where: { barberId_dayOfWeek: { barberId: barber.id, dayOfWeek: dow } },
        update: {
          isWorking,
          startTime: b.workStart,
          endTime: b.workEnd,
          breakStart: "14:00",
          breakEnd: "14:30",
        },
        create: {
          barberId: barber.id,
          dayOfWeek: dow,
          isWorking,
          startTime: b.workStart,
          endTime: b.workEnd,
          breakStart: "14:00",
          breakEnd: "14:30",
        },
      });
    }
  }

  // 4. Примеры исключений всех 5 типов
  const artemId = barberIdBySlug.get("artem-volkov")!;
  const maratId = barberIdBySlug.get("marat-safin")!;
  const dmitryId = barberIdBySlug.get("dmitry-orlov")!;
  const timurId = barberIdBySlug.get("timur-gromov")!;

  await prisma.scheduleException.deleteMany({});
  await prisma.scheduleException.createMany({
    data: [
      {
        barberId: artemId,
        date: dateOnly(7),
        type: ExceptionType.DAY_OFF,
        status: ExceptionStatus.APPROVED,
        reason: "Личный выходной",
        createdByRole: Role.ADMIN,
      },
      {
        barberId: maratId,
        date: dateOnly(12),
        type: ExceptionType.VACATION,
        status: ExceptionStatus.APPROVED,
        reason: "Плановый отпуск",
        createdByRole: Role.ADMIN,
      },
      {
        barberId: dmitryId,
        date: dateOnly(5),
        type: ExceptionType.EXTRA_BREAK,
        status: ExceptionStatus.APPROVED,
        breakStart: "16:30",
        breakEnd: "17:30",
        reason: "Технический перерыв",
        createdByRole: Role.BARBER,
      },
      {
        barberId: timurId,
        date: dateOnly(9),
        type: ExceptionType.CUSTOM_HOURS,
        status: ExceptionStatus.APPROVED,
        startTime: "12:00",
        endTime: "20:00",
        reason: "Сокращённая смена",
        createdByRole: Role.ADMIN,
      },
      {
        barberId: dmitryId,
        date: dateOnly(15),
        type: ExceptionType.SICK_LEAVE,
        status: ExceptionStatus.PENDING,
        reason: "Запрос на отгул",
        createdByRole: Role.BARBER,
      },
    ],
  });

  // 5. Клиенты (Ташкент +998)
  const clientFixtures = [
    { name: "Сардор А.", phone: "+998901112233", telegramUsername: "sardor_a" },
    { name: "Тимур К.", phone: "+998902223344", telegramUsername: "timur_k" },
    { name: "Жасур Р.", phone: "+998933334455", telegramUsername: "jasur_r" },
    { name: "Андрей М.", phone: "+998974445566", telegramUsername: "andrey_m" },
    { name: "Кирилл С.", phone: "+998995556677", telegramUsername: "kirill_s" },
    { name: "Бекзод Т.", phone: "+998916667788", telegramUsername: "bekzod_t" },
  ];

  const clients = [];
  for (const c of clientFixtures) {
    const record = await prisma.client.upsert({
      where: { phone: c.phone },
      update: { name: c.name, telegramUsername: c.telegramUsername },
      create: c,
    });
    clients.push(record);
  }

  // Приватные заметки мастера о клиенте
  await prisma.barberClientNote.upsert({
    where: { barberId_clientId: { barberId: artemId, clientId: clients[0].id } },
    update: { note: "Насадка 3 мм по бокам, естественный пробор слева. Предпочитает двойной эспрессо." },
    create: {
      barberId: artemId,
      clientId: clients[0].id,
      note: "Насадка 3 мм по бокам, естественный пробор слева. Предпочитает двойной эспрессо.",
    },
  });

  await prisma.barberClientNote.upsert({
    where: { barberId_clientId: { barberId: maratId, clientId: clients[1].id } },
    update: { note: "Борода: чёткая линия скул, горячее полотенце без ментола." },
    create: {
      barberId: maratId,
      clientId: clients[1].id,
      note: "Борода: чёткая линия скул, горячее полотенце без ментола.",
    },
  });

  // 6. Тестовые записи (прошлые COMPLETED + будущие CONFIRMED + 1 CANCELLED + 1 NO_SHOW)
  const sigCut = serviceBySlug.get("signature-cut")!;
  const fadeCut = serviceBySlug.get("skin-fade-crop")!;
  const ritual = serviceBySlug.get("krom-full-ritual")!;
  const beard = serviceBySlug.get("beard-architecture")!;

  const bookingFixtures = [
    {
      publicToken: "KRMSEED01",
      barberId: artemId,
      service: sigCut,
      clientId: clients[0].id,
      startsAt: tashkentDate(-5, 12, 0),
      status: BookingStatus.COMPLETED,
      source: BookingSource.WEB,
      completedAt: tashkentDate(-5, 13, 0),
    },
    {
      publicToken: "KRMSEED02",
      barberId: artemId,
      service: ritual,
      clientId: clients[0].id, // Повторный клиент для метрики retention
      startsAt: tashkentDate(-2, 15, 0),
      status: BookingStatus.COMPLETED,
      source: BookingSource.TELEGRAM,
      completedAt: tashkentDate(-2, 16, 30),
    },
    {
      publicToken: "KRMSEED03",
      barberId: maratId,
      service: beard,
      clientId: clients[1].id,
      startsAt: tashkentDate(-3, 18, 0),
      status: BookingStatus.COMPLETED,
      source: BookingSource.ADMIN,
      completedAt: tashkentDate(-3, 18, 45),
    },
    {
      publicToken: "KRMSEED04",
      barberId: dmitryId,
      service: fadeCut,
      clientId: clients[2].id,
      startsAt: tashkentDate(-1, 16, 0),
      status: BookingStatus.NO_SHOW,
      source: BookingSource.WEB,
    },
    {
      publicToken: "KRMSEED05",
      barberId: timurId,
      service: sigCut,
      clientId: clients[3].id,
      startsAt: tashkentDate(1, 11, 0),
      status: BookingStatus.CONFIRMED,
      source: BookingSource.WEB,
    },
    {
      publicToken: "KRMSEED06",
      barberId: artemId,
      service: ritual,
      clientId: clients[4].id,
      startsAt: tashkentDate(1, 15, 0),
      status: BookingStatus.CONFIRMED,
      source: BookingSource.TELEGRAM,
    },
    {
      publicToken: "KRMSEED07",
      barberId: maratId,
      service: fadeCut,
      clientId: clients[5].id,
      startsAt: tashkentDate(2, 17, 0),
      status: BookingStatus.CONFIRMED,
      source: BookingSource.WEB,
    },
    {
      publicToken: "KRMSEED08",
      barberId: dmitryId,
      service: sigCut,
      clientId: clients[2].id,
      startsAt: tashkentDate(2, 13, 0),
      status: BookingStatus.CANCELLED,
      source: BookingSource.TELEGRAM,
      cancelledAt: tashkentDate(0, 10, 0),
    },
  ];

  for (const bf of bookingFixtures) {
    const endsAt = new Date(bf.startsAt.getTime() + bf.service.durationMin * 60_000);
    await prisma.booking.upsert({
      where: { publicToken: bf.publicToken },
      update: {
        status: bf.status,
        startsAt: bf.startsAt,
        endsAt,
        priceUzs: bf.service.priceUzs,
        durationMin: bf.service.durationMin,
      },
      create: {
        publicToken: bf.publicToken,
        barberId: bf.barberId,
        serviceId: bf.service.id,
        clientId: bf.clientId,
        startsAt: bf.startsAt,
        endsAt,
        priceUzs: bf.service.priceUzs,
        durationMin: bf.service.durationMin,
        status: bf.status,
        source: bf.source,
        completedAt: bf.completedAt,
        cancelledAt: bf.cancelledAt,
      },
    });
  }

  // 7. Отзывы (8 опубликованных)
  await prisma.review.deleteMany({});
  for (const r of REVIEWS) {
    const barberId = barberIdByMockId.get(r.barberId);
    if (!barberId) continue;
    await prisma.review.create({
      data: {
        barberId,
        authorName: r.authorName,
        rating: r.rating,
        comment: r.comment,
        serviceName: r.serviceName,
        adminReply: r.adminReply,
        isPublished: r.isPublished,
      },
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((err) => {
    console.error("Seed error:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
