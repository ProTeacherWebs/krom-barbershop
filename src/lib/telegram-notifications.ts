import { Api, InlineKeyboard } from "grammy";
import { NotificationType, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { TASHKENT_OFFSET_MS } from "@/lib/slots";
import { formatPrice } from "@/lib/utils";

export function getTelegramApi(): Api | null {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;
  return new Api(token);
}

export function formatTashkentDateTimeRu(date: Date): string {
  const shifted = new Date(date.getTime() + TASHKENT_OFFSET_MS);
  const d = String(shifted.getUTCDate()).padStart(2, "0");
  const m = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const y = shifted.getUTCFullYear();
  const hh = String(shifted.getUTCHours()).padStart(2, "0");
  const mm = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${d}.${m}.${y} в ${hh}:${mm}`;
}

export function buildBookingManageKeyboard(
  bookingId: string,
  includeConfirm = false
): InlineKeyboard {
  const kb = new InlineKeyboard();
  if (includeConfirm) {
    kb.text("✅ Подтвердить", `bk:confirm:${bookingId}`).row();
  }
  kb.text("🔄 Перенести", `bk:resched:${bookingId}`).text(
    "❌ Отменить",
    `bk:cancel:${bookingId}`
  );
  return kb;
}

export function buildReviewRatingKeyboard(bookingId: string): InlineKeyboard {
  const kb = new InlineKeyboard();
  for (let r = 1; r <= 5; r++) {
    kb.text(`⭐ ${r}`, `rev:rate:${bookingId}:${r}`);
  }
  return kb;
}

async function recordNotificationLog(
  bookingId: string,
  type: NotificationType,
  payloadJson: Prisma.InputJsonValue
): Promise<void> {
  await prisma.notificationLog.upsert({
    where: { bookingId_type: { bookingId, type } },
    update: { sentAt: new Date(), payloadJson },
    create: {
      bookingId,
      type,
      channel: "TELEGRAM",
      payloadJson,
    },
  });
}

async function loadBookingForNotification(bookingId: string) {
  return prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      barber: { select: { id: true, name: true, grade: true, telegramChatId: true } },
      service: { select: { id: true, name: true } },
      client: { select: { id: true, name: true, phone: true, telegramChatId: true } },
      review: { select: { id: true } },
    },
  });
}

export async function notifyBookingCreated(bookingId: string): Promise<void> {
  const api = getTelegramApi();
  if (!api) return;

  try {
    const b = await loadBookingForNotification(bookingId);
    if (!b) return;
    const when = formatTashkentDateTimeRu(b.startsAt);

    if (b.client.telegramChatId) {
      const text = [
        "✂️ Запись подтверждена — KROM Barbershop",
        "",
        `Услуга: ${b.service.name}`,
        `Мастер: ${b.barber.name}`,
        `Когда: ${when}`,
        `Стоимость: ${formatPrice(b.priceUzs)}`,
        `Номер брони: ${b.publicToken}`,
        "",
        "Мы напомним вам о визите за 24 часа и за 1 час.",
      ].join("\n");

      try {
        await api.sendMessage(b.client.telegramChatId, text, {
          reply_markup: buildBookingManageKeyboard(b.id, false),
        });
        await recordNotificationLog(b.id, NotificationType.BOOKING_CREATED, {
          chatId: b.client.telegramChatId,
        });
      } catch (err) {
        console.error("Failed to notify client (created):", err);
      }
    }

    if (b.barber.telegramChatId) {
      const barberText = [
        "🆕 Новая запись к вам",
        "",
        `Клиент: ${b.client.name} (${b.client.phone})`,
        `Услуга: ${b.service.name}`,
        `Когда: ${when}`,
        `Стоимость: ${formatPrice(b.priceUzs)}`,
        b.clientComment ? `Комментарий: ${b.clientComment}` : null,
      ]
        .filter(Boolean)
        .join("\n");

      try {
        await api.sendMessage(b.barber.telegramChatId, barberText);
        await recordNotificationLog(b.id, NotificationType.BARBER_NEW_BOOKING, {
          chatId: b.barber.telegramChatId,
        });
      } catch (err) {
        console.error("Failed to notify barber (created):", err);
      }
    }
  } catch (err) {
    console.error("notifyBookingCreated error:", err);
  }
}

export async function notifyBookingRescheduled(bookingId: string): Promise<void> {
  const api = getTelegramApi();
  if (!api) return;

  try {
    const b = await loadBookingForNotification(bookingId);
    if (!b) return;
    const when = formatTashkentDateTimeRu(b.startsAt);

    if (b.client.telegramChatId) {
      const text = [
        "🔄 Ваша запись перенесена",
        "",
        `Услуга: ${b.service.name}`,
        `Мастер: ${b.barber.name}`,
        `Новое время: ${when}`,
        `Номер брони: ${b.publicToken}`,
      ].join("\n");

      try {
        await api.sendMessage(b.client.telegramChatId, text, {
          reply_markup: buildBookingManageKeyboard(b.id, false),
        });
        await recordNotificationLog(b.id, NotificationType.BOOKING_RESCHEDULED, {
          chatId: b.client.telegramChatId,
          when,
        });
      } catch (err) {
        console.error("Failed to notify client (rescheduled):", err);
      }
    }

    if (b.barber.telegramChatId) {
      const barberText = [
        "🔄 Запись перенесена",
        "",
        `Клиент: ${b.client.name}`,
        `Услуга: ${b.service.name}`,
        `Новое время: ${when}`,
        `Номер брони: ${b.publicToken}`,
      ].join("\n");

      try {
        await api.sendMessage(b.barber.telegramChatId, barberText);
        await recordNotificationLog(b.id, NotificationType.BARBER_RESCHEDULED, {
          chatId: b.barber.telegramChatId,
          when,
        });
      } catch (err) {
        console.error("Failed to notify barber (rescheduled):", err);
      }
    }
  } catch (err) {
    console.error("notifyBookingRescheduled error:", err);
  }
}

export async function notifyBookingCancelled(bookingId: string): Promise<void> {
  const api = getTelegramApi();
  if (!api) return;

  try {
    const b = await loadBookingForNotification(bookingId);
    if (!b) return;
    const when = formatTashkentDateTimeRu(b.startsAt);

    if (b.client.telegramChatId) {
      const text = [
        "❌ Запись отменена",
        "",
        `Услуга: ${b.service.name}`,
        `Мастер: ${b.barber.name}`,
        `Дата: ${when}`,
        `Номер брони: ${b.publicToken}`,
        "",
        "Будем рады видеть вас снова в KROM Barbershop.",
      ].join("\n");

      try {
        await api.sendMessage(b.client.telegramChatId, text);
        await recordNotificationLog(b.id, NotificationType.BOOKING_CANCELLED, {
          chatId: b.client.telegramChatId,
        });
      } catch (err) {
        console.error("Failed to notify client (cancelled):", err);
      }
    }

    if (b.barber.telegramChatId) {
      const barberText = [
        "❌ Запись отменена",
        "",
        `Клиент: ${b.client.name}`,
        `Услуга: ${b.service.name}`,
        `Освободившееся время: ${when}`,
      ].join("\n");

      try {
        await api.sendMessage(b.barber.telegramChatId, barberText);
        await recordNotificationLog(b.id, NotificationType.BARBER_CANCELLED, {
          chatId: b.barber.telegramChatId,
        });
      } catch (err) {
        console.error("Failed to notify barber (cancelled):", err);
      }
    }
  } catch (err) {
    console.error("notifyBookingCancelled error:", err);
  }
}

export async function sendReviewRequest(bookingId: string): Promise<boolean> {
  const api = getTelegramApi();
  if (!api) return false;

  try {
    const existingLog = await prisma.notificationLog.findUnique({
      where: {
        bookingId_type: {
          bookingId,
          type: NotificationType.REVIEW_REQUEST,
        },
      },
    });
    if (existingLog) return false;

    const b = await loadBookingForNotification(bookingId);
    if (!b || b.review || !b.client.telegramChatId) return false;

    const text = [
      "Спасибо за визит в KROM Barbershop! ✨",
      "",
      `Как прошла услуга «${b.service.name}» у мастера ${b.barber.name}?`,
      "Поставьте оценку от 1 до 5 — это займёт пару секунд:",
    ].join("\n");

    await api.sendMessage(b.client.telegramChatId, text, {
      reply_markup: buildReviewRatingKeyboard(b.id),
    });

    await recordNotificationLog(b.id, NotificationType.REVIEW_REQUEST, {
      chatId: b.client.telegramChatId,
    });
    return true;
  } catch (err) {
    console.error("sendReviewRequest error:", err);
    return false;
  }
}
