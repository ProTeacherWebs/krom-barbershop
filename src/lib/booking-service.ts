import { BookingSource, BookingStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  getAvailableSlotsForBarber,
  parseTashkentDateTime,
} from "@/lib/slots";
import {
  PAYMENT_PROVIDER_PAYCOM,
  PAYMENT_RESERVATION_MINUTES,
  releaseExpiredPendingBookings,
} from "@/lib/payments";
import {
  notifyBookingCancelled,
  notifyBookingCreated,
  notifyBookingRescheduled,
} from "@/lib/telegram-notifications";

export class BookingValidationError extends Error {
  readonly status = 400;
  readonly code = "VALIDATION_ERROR";
  constructor(message: string) {
    super(message);
    this.name = "BookingValidationError";
  }
}

export class BookingNotFoundError extends Error {
  readonly status = 404;
  readonly code = "NOT_FOUND";
  constructor(message: string) {
    super(message);
    this.name = "BookingNotFoundError";
  }
}

export class BookingConflictError extends Error {
  readonly status = 409;
  readonly code = "SLOT_CONFLICT";
  constructor(
    message = "Выбранное время только что заняли. Пожалуйста, выберите другой слот."
  ) {
    super(message);
    this.name = "BookingConflictError";
  }
}

export function normalizeUzPhone(raw: string): string {
  const digits = raw.replace(/\D/g, "");
  const normalized = digits.startsWith("998") ? digits : `998${digits}`;
  if (normalized.length !== 12) {
    throw new BookingValidationError(
      "Введите корректный номер телефона в формате +998 (XX) XXX-XX-XX."
    );
  }
  return `+${normalized}`;
}

export function isExclusionConstraintError(err: unknown): boolean {
  if (!err || typeof err !== "object") return false;
  const msg = err instanceof Error ? err.message : String(err);
  const code = "code" in err ? String((err as { code?: unknown }).code) : "";
  const meta =
    "meta" in err && typeof (err as { meta?: unknown }).meta === "object"
      ? JSON.stringify((err as { meta?: unknown }).meta)
      : "";
  return (
    code === "23P01" ||
    msg.includes("23P01") ||
    msg.includes("booking_no_overlap_per_barber") ||
    meta.includes("23P01") ||
    meta.includes("booking_no_overlap_per_barber")
  );
}

function generatePublicToken(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let token = "KRM";
  for (let i = 0; i < 6; i++) {
    token += chars[Math.floor(Math.random() * chars.length)];
  }
  return token;
}

export interface CreateBookingInput {
  serviceId?: string;
  serviceSlug?: string;
  barberId?: string;
  barberSlug?: string;
  dateIso: string; // YYYY-MM-DD
  time: string; // HH:mm
  clientName: string;
  clientPhone: string;
  clientComment?: string;
  source?: BookingSource;
  telegramUserId?: string;
  telegramChatId?: string;
  telegramUsername?: string;
  skipLeadCheck?: boolean;
  paymentMethod?: "ON_SITE" | "PAYCOM";
}

export interface BookingSummary {
  id: string;
  publicToken: string;
  status: BookingStatus;
  source: BookingSource;
  startsAt: string;
  endsAt: string;
  priceUzs: number;
  durationMin: number;
  clientComment: string | null;
  paymentStatus: PaymentStatus;
  paymentProvider: string | null;
  paymentAmountUzs: number | null;
  paidAt: string | null;
  expiresAt: string | null;
  barber: { id: string; slug: string; name: string; grade: string };
  service: { id: string; slug: string; name: string; durationMin: number; priceUzs: number };
  client: { id: string; name: string; phone: string };
}

export async function createBooking(input: CreateBookingInput): Promise<{
  booking: BookingSummary;
  telegramDeepLink: string;
}> {
  const {
    serviceId,
    serviceSlug,
    barberId,
    barberSlug,
    dateIso,
    time,
    clientName,
    clientPhone,
    clientComment,
    source = BookingSource.WEB,
    telegramUserId,
    telegramChatId,
    telegramUsername,
    skipLeadCheck = false,
    paymentMethod = "ON_SITE",
  } = input;

  // Release any expired unpaid PENDING reservations so btree_gist frees the slot
  await releaseExpiredPendingBookings().catch(() => {});

  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateIso)) {
    throw new BookingValidationError("Некорректный формат даты (ожидается YYYY-MM-DD).");
  }
  if (!/^\d{2}:\d{2}$/.test(time)) {
    throw new BookingValidationError("Некорректный формат времени (ожидается HH:mm).");
  }

  const trimmedName = clientName.trim();
  if (trimmedName.length < 2) {
    throw new BookingValidationError("Укажите имя (минимум 2 символа).");
  }
  const normalizedPhone = normalizeUzPhone(clientPhone);

  const service = serviceId
    ? await prisma.service.findUnique({ where: { id: serviceId } })
    : serviceSlug
      ? await prisma.service.findUnique({ where: { slug: serviceSlug } })
      : null;

  if (!service || !service.isActive) {
    throw new BookingNotFoundError("Выбранная услуга не найдена или недоступна.");
  }

  const isAnyBarber = !barberId && (!barberSlug || barberSlug === "any");

  const candidateBarbers = isAnyBarber
    ? await prisma.barber.findMany({
        where: {
          isActive: true,
          services: { some: { serviceId: service.id } },
        },
        orderBy: { sortOrder: "asc" },
        include: { services: { where: { serviceId: service.id } } },
      })
    : await prisma.barber.findMany({
        where: {
          isActive: true,
          ...(barberId ? { id: barberId } : { slug: barberSlug }),
        },
        include: { services: { where: { serviceId: service.id } } },
      });

  if (candidateBarbers.length === 0) {
    throw new BookingNotFoundError("Выбранный мастер не найден или недоступен.");
  }

  // Upsert клиента по нормализованному номеру
  const client = await prisma.client.upsert({
    where: { phone: normalizedPhone },
    update: {
      name: trimmedName,
      ...(telegramUserId ? { telegramUserId } : {}),
      ...(telegramChatId ? { telegramChatId } : {}),
      ...(telegramUsername ? { telegramUsername } : {}),
    },
    create: {
      name: trimmedName,
      phone: normalizedPhone,
      telegramUserId,
      telegramChatId,
      telegramUsername,
    },
  });

  const startsAt = parseTashkentDateTime(dateIso, time);
  let lastConflict = false;

  for (const barber of candidateBarbers) {
    const link = barber.services[0];
    if (!isAnyBarber && !link) {
      throw new BookingValidationError("Этот мастер не выполняет выбранную услугу.");
    }

    const durationMin = link?.customDurationMin ?? service.durationMin;
    const priceUzs = link?.customPriceUzs ?? service.priceUzs;

    // Проверяем расписание, исключения и активные записи
    const availability = await getAvailableSlotsForBarber({
      barberId: barber.id,
      durationMin,
      dateIso,
      minLeadMinutes: skipLeadCheck ? 0 : 30,
    });
    const slotMatch = availability.slots.find((s) => s.time === time);
    if (!slotMatch || !slotMatch.available) {
      lastConflict = true;
      continue;
    }

    const endsAt = new Date(startsAt.getTime() + durationMin * 60_000);
    const requiresPayment = paymentMethod === "PAYCOM";
    const expiresAt = requiresPayment
      ? new Date(Date.now() + PAYMENT_RESERVATION_MINUTES * 60_000)
      : null;

    try {
      const created = await prisma.booking.create({
        data: {
          publicToken: generatePublicToken(),
          barberId: barber.id,
          serviceId: service.id,
          clientId: client.id,
          startsAt,
          endsAt,
          priceUzs,
          durationMin,
          status: requiresPayment ? BookingStatus.PENDING : BookingStatus.CONFIRMED,
          source,
          clientComment: clientComment?.trim() || null,
          paymentStatus: requiresPayment ? PaymentStatus.PENDING : PaymentStatus.UNPAID,
          paymentProvider: requiresPayment ? PAYMENT_PROVIDER_PAYCOM : null,
          paymentAmountUzs: requiresPayment ? priceUzs : null,
          expiresAt,
        },
        include: {
          barber: { select: { id: true, slug: true, name: true, grade: true } },
          service: {
            select: {
              id: true,
              slug: true,
              name: true,
              durationMin: true,
              priceUzs: true,
            },
          },
          client: { select: { id: true, name: true, phone: true } },
        },
      });

      const botUsername =
        process.env.TELEGRAM_BOT_USERNAME ||
        process.env.NEXT_PUBLIC_TELEGRAM_BOT_USERNAME ||
        "krom_barber_bot";

      if (!requiresPayment) {
        void notifyBookingCreated(created.id).catch(() => {});
      }

      return {
        booking: {
          id: created.id,
          publicToken: created.publicToken,
          status: created.status,
          source: created.source,
          startsAt: created.startsAt.toISOString(),
          endsAt: created.endsAt.toISOString(),
          priceUzs: created.priceUzs,
          durationMin: created.durationMin,
          clientComment: created.clientComment,
          paymentStatus: created.paymentStatus,
          paymentProvider: created.paymentProvider,
          paymentAmountUzs: created.paymentAmountUzs,
          paidAt: created.paidAt?.toISOString() ?? null,
          expiresAt: created.expiresAt?.toISOString() ?? null,
          barber: created.barber,
          service: created.service,
          client: created.client,
        },
        telegramDeepLink: `https://t.me/${botUsername}?start=booking_${created.publicToken}`,
      };
    } catch (err) {
      if (isExclusionConstraintError(err)) {
        lastConflict = true;
        continue;
      }
      throw err;
    }
  }

  if (lastConflict) {
    throw new BookingConflictError();
  }
  throw new BookingConflictError("На выбранное время нет свободных мастеров.");
}

export async function rescheduleBooking(params: {
  bookingId: string;
  dateIso: string;
  time: string;
  barberId?: string;
}): Promise<BookingSummary> {
  const { bookingId, dateIso, time, barberId } = params;
  const existing = await prisma.booking.findFirst({
    where: { OR: [{ id: bookingId }, { publicToken: bookingId }] },
    include: { service: true },
  });

  if (!existing) {
    throw new BookingNotFoundError("Запись не найдена.");
  }
  if (
    existing.status === BookingStatus.CANCELLED ||
    existing.status === BookingStatus.COMPLETED
  ) {
    throw new BookingValidationError("Нельзя перенести завершённую или отменённую запись.");
  }

  const targetBarberId = barberId ?? existing.barberId;
  const availability = await getAvailableSlotsForBarber({
    barberId: targetBarberId,
    durationMin: existing.durationMin,
    dateIso,
    minLeadMinutes: 0,
  });
  const slot = availability.slots.find((s) => s.time === time);
  const sameSlot =
    targetBarberId === existing.barberId &&
    parseTashkentDateTime(dateIso, time).getTime() === existing.startsAt.getTime();

  if (!sameSlot && (!slot || !slot.available)) {
    throw new BookingConflictError();
  }

  const startsAt = parseTashkentDateTime(dateIso, time);
  const endsAt = new Date(startsAt.getTime() + existing.durationMin * 60_000);

  try {
    const updated = await prisma.booking.update({
      where: { id: existing.id },
      data: {
        barberId: targetBarberId,
        startsAt,
        endsAt,
        status: BookingStatus.CONFIRMED,
      },
      include: {
        barber: { select: { id: true, slug: true, name: true, grade: true } },
        service: {
          select: {
            id: true,
            slug: true,
            name: true,
            durationMin: true,
            priceUzs: true,
          },
        },
        client: { select: { id: true, name: true, phone: true } },
      },
    });

    void notifyBookingRescheduled(updated.id).catch(() => {});

    return {
      id: updated.id,
      publicToken: updated.publicToken,
      status: updated.status,
      source: updated.source,
      startsAt: updated.startsAt.toISOString(),
      endsAt: updated.endsAt.toISOString(),
      priceUzs: updated.priceUzs,
      durationMin: updated.durationMin,
      clientComment: updated.clientComment,
      paymentStatus: updated.paymentStatus,
      paymentProvider: updated.paymentProvider,
      paymentAmountUzs: updated.paymentAmountUzs,
      paidAt: updated.paidAt?.toISOString() ?? null,
      expiresAt: updated.expiresAt?.toISOString() ?? null,
      barber: updated.barber,
      service: updated.service,
      client: updated.client,
    };
  } catch (err) {
    if (isExclusionConstraintError(err)) {
      throw new BookingConflictError();
    }
    throw err;
  }
}

export async function cancelBooking(bookingId: string): Promise<BookingSummary> {
  const existing = await prisma.booking.findFirst({
    where: { OR: [{ id: bookingId }, { publicToken: bookingId }] },
  });

  if (!existing) {
    throw new BookingNotFoundError("Запись не найдена.");
  }

  const updated = await prisma.booking.update({
    where: { id: existing.id },
    data: {
      status: BookingStatus.CANCELLED,
      cancelledAt: new Date(),
    },
    include: {
      barber: { select: { id: true, slug: true, name: true, grade: true } },
      service: {
        select: {
          id: true,
          slug: true,
          name: true,
          durationMin: true,
          priceUzs: true,
        },
      },
      client: { select: { id: true, name: true, phone: true } },
    },
  });

  void notifyBookingCancelled(updated.id).catch(() => {});

  return {
    id: updated.id,
    publicToken: updated.publicToken,
    status: updated.status,
    source: updated.source,
    startsAt: updated.startsAt.toISOString(),
    endsAt: updated.endsAt.toISOString(),
    priceUzs: updated.priceUzs,
    durationMin: updated.durationMin,
    clientComment: updated.clientComment,
    paymentStatus: updated.paymentStatus,
    paymentProvider: updated.paymentProvider,
    paymentAmountUzs: updated.paymentAmountUzs,
    paidAt: updated.paidAt?.toISOString() ?? null,
    expiresAt: updated.expiresAt?.toISOString() ?? null,
    barber: updated.barber,
    service: updated.service,
    client: updated.client,
  };
}
