import { InlineKeyboard } from "grammy";
import { BookingStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import type { BookingSummary } from "@/lib/booking-service";
import {
  formatTashkentDateTimeRu,
  getTelegramApi,
  notifyBookingCreated,
} from "@/lib/telegram-notifications";
import { formatPrice } from "@/lib/utils";

export const PAYMENT_RESERVATION_MINUTES = 10;
export const PAYMENT_PROVIDER_PAYCOM = "PAYCOM";

export function isPaycomConfigured(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return Boolean(env.TELEGRAM_PAYCOM_PROVIDER_TOKEN?.trim());
}

/**
 * Converts UZS (so'm) to minor units (tiyin) required by Telegram Payments API.
 * 1 UZS = 100 tiyin.
 */
export function toUzsTiyin(priceUzs: number): number {
  return Math.max(0, Math.round(priceUzs * 100));
}

export function buildPaycomInvoicePayload(bookingId: string): string {
  return `paycom:booking:${bookingId}`;
}

export function parsePaycomInvoicePayload(payload: string): string | null {
  const match = payload.trim().match(/^paycom:booking:([A-Za-z0-9_-]+)$/);
  return match ? match[1] : null;
}

export function validatePreCheckout(params: {
  booking: {
    id: string;
    status: BookingStatus;
    paymentStatus: PaymentStatus;
    priceUzs: number;
    paymentAmountUzs: number | null;
    expiresAt: Date | null;
  } | null;
  currency: string;
  totalAmountTiyin: number;
  now?: Date;
}): { ok: true } | { ok: false; errorMessage: string } {
  const { booking, currency, totalAmountTiyin, now = new Date() } = params;

  if (!booking) {
    return { ok: false, errorMessage: "Запись не найдена." };
  }
  if (booking.paymentStatus === PaymentStatus.PAID) {
    return { ok: false, errorMessage: "Эта запись уже оплачена." };
  }
  if (
    booking.status !== BookingStatus.PENDING ||
    booking.paymentStatus !== PaymentStatus.PENDING
  ) {
    return {
      ok: false,
      errorMessage: "Срок резерва истёк или запись была отменена.",
    };
  }
  if (booking.expiresAt && booking.expiresAt.getTime() <= now.getTime()) {
    return {
      ok: false,
      errorMessage:
        "Время резерва (10 минут) истекло. Пожалуйста, выберите свободный слот заново.",
    };
  }
  if (currency !== "UZS") {
    return { ok: false, errorMessage: "Поддерживается только валюта UZS." };
  }

  const expectedTiyin = toUzsTiyin(booking.paymentAmountUzs ?? booking.priceUzs);
  if (totalAmountTiyin !== expectedTiyin) {
    return {
      ok: false,
      errorMessage: "Сумма оплаты не совпадает со стоимостью услуги.",
    };
  }

  return { ok: true };
}

/**
 * Automatically cancels expired unpaid PENDING reservations so btree_gist
 * releases the time slot immediately for other clients.
 */
export async function releaseExpiredPendingBookings(
  now: Date = new Date()
): Promise<number> {
  const res = await prisma.booking.updateMany({
    where: {
      status: BookingStatus.PENDING,
      paymentStatus: PaymentStatus.PENDING,
      expiresAt: { lt: now },
    },
    data: {
      status: BookingStatus.CANCELLED,
      paymentStatus: PaymentStatus.FAILED,
      cancelledAt: now,
    },
  });
  return res.count;
}

function buildInvoiceDetails(booking: {
  id: string;
  publicToken: string;
  startsAt: Date;
  priceUzs: number;
  paymentAmountUzs: number | null;
  barber: { name: string };
  service: { name: string };
}) {
  const amountUzs = booking.paymentAmountUzs ?? booking.priceUzs;
  const title = `KROM: ${booking.service.name}`.slice(0, 32);
  const when = formatTashkentDateTimeRu(booking.startsAt);
  const description = [
    `Мастер: ${booking.barber.name}`,
    `Время: ${when}`,
    `Бронь: ${booking.publicToken}`,
    `Слот зарезервирован на ${PAYMENT_RESERVATION_MINUTES} мин.`,
  ]
    .join(" · ")
    .slice(0, 255);

  return {
    title,
    description,
    amountUzs,
    payload: buildPaycomInvoicePayload(booking.id),
    prices: [
      {
        label: booking.service.name.slice(0, 32),
        amount: toUzsTiyin(amountUzs),
      },
    ],
  };
}

export async function sendPaycomInvoiceToChat(params: {
  chatId: string;
  bookingId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const providerToken = process.env.TELEGRAM_PAYCOM_PROVIDER_TOKEN?.trim();
  const api = getTelegramApi();
  if (!providerToken || !api) {
    return {
      ok: false,
      error: "Оплата через Paycom (Payme) пока не настроена.",
    };
  }

  const booking = await prisma.booking.findUnique({
    where: { id: params.bookingId },
    include: {
      barber: { select: { name: true } },
      service: { select: { name: true } },
    },
  });
  if (!booking) {
    return { ok: false, error: "Запись не найдена." };
  }

  const details = buildInvoiceDetails(booking);
  const kb = new InlineKeyboard()
    .pay(`💳 Оплатить ${formatPrice(details.amountUzs)}`)
    .row()
    .text("💵 Оплатить в клубе", `pay:onsite:${booking.id}`)
    .text("❌ Отменить", `bk:cancel:${booking.id}`);

  try {
    await api.sendInvoice(
      params.chatId,
      details.title,
      details.description,
      details.payload,
      "UZS",
      details.prices,
      {
        provider_token: providerToken,
        reply_markup: kb,
      }
    );
    return { ok: true };
  } catch (err) {
    console.error("sendPaycomInvoiceToChat error:", err);
    return {
      ok: false,
      error: "Не удалось отправить счёт Payme. Попробуйте позже или выберите оплату в клубе.",
    };
  }
}

export async function createPaycomInvoiceLink(
  bookingId: string
): Promise<string | null> {
  const providerToken = process.env.TELEGRAM_PAYCOM_PROVIDER_TOKEN?.trim();
  const api = getTelegramApi();
  if (!providerToken || !api) return null;

  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      barber: { select: { name: true } },
      service: { select: { name: true } },
    },
  });
  if (!booking) return null;

  const details = buildInvoiceDetails(booking);
  try {
    return await api.createInvoiceLink(
      details.title,
      details.description,
      details.payload,
      providerToken,
      "UZS",
      details.prices
    );
  } catch (err) {
    console.error("createPaycomInvoiceLink error:", err);
    return null;
  }
}

export async function completePaycomPayment(params: {
  bookingId: string;
  telegramPaymentChargeId: string;
  providerPaymentChargeId: string;
}): Promise<BookingSummary | null> {
  const existing = await prisma.booking.findUnique({
    where: { id: params.bookingId },
    select: { id: true },
  });
  if (!existing) return null;

  const updated = await prisma.booking.update({
    where: { id: params.bookingId },
    data: {
      status: BookingStatus.CONFIRMED,
      paymentStatus: PaymentStatus.PAID,
      paymentProvider: PAYMENT_PROVIDER_PAYCOM,
      telegramPaymentChargeId: params.telegramPaymentChargeId,
      providerPaymentChargeId: params.providerPaymentChargeId,
      paidAt: new Date(),
      expiresAt: null,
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

  void notifyBookingCreated(updated.id).catch(() => {});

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

export function formatPaymentReceiptMessage(
  booking: BookingSummary,
  providerChargeId?: string
): string {
  const amount = booking.paymentAmountUzs ?? booking.priceUzs;
  return [
    "✅ Оплата получена! Запись подтверждена.",
    "",
    `Услуга: ${booking.service.name}`,
    `Мастер: ${booking.barber.name}`,
    `Когда: ${formatTashkentDateTimeRu(new Date(booking.startsAt))}`,
    `Оплачено через Payme: ${formatPrice(amount)}`,
    `Номер брони: ${booking.publicToken}`,
    providerChargeId ? `Код транзакции: ${providerChargeId}` : null,
    "",
    "Мы напомним вам о визите за 24 часа и за 1 час.",
  ]
    .filter(Boolean)
    .join("\n");
}
