import { Bot, InlineKeyboard, Keyboard } from "grammy";
import { BookingSource, BookingStatus, PaymentStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { CLUB_INFO } from "@/data/mock-data";
import {
  BookingConflictError,
  cancelBooking,
  createBooking,
  rescheduleBooking,
} from "@/lib/booking-service";
import {
  completePaycomPayment,
  formatPaymentReceiptMessage,
  isPaycomConfigured,
  parsePaycomInvoicePayload,
  releaseExpiredPendingBookings,
  sendPaycomInvoiceToChat,
  validatePreCheckout,
} from "@/lib/payments";
import {
  formatDateRuShort,
  getAvailableSlots,
  getAvailableSlotsForBarber,
  getTashkentNowParts,
} from "@/lib/slots";
import {
  buildAlternativesKeyboard,
  checkBarberAvailabilityDetailed,
  formatBookingSuccessMessage,
} from "@/lib/ai-booking-alternatives";
import {
  clearDialogDraft,
  handleAiBookingMessage,
  loadDialogSession,
  saveDialogSession,
} from "@/lib/telegram-ai-agent";
import { hasAnyAiProviderConfigured } from "@/lib/ai-providers";
import { parseStartDeepLinkToken } from "@/lib/telegram-auth";
import {
  buildBookingManageKeyboard,
  formatTashkentDateTimeRu,
  notifyBookingCreated,
} from "@/lib/telegram-notifications";
import { formatDuration, formatPrice } from "@/lib/utils";

let botInstance: Bot | null = null;
let botInitPromise: Promise<void> | null = null;
let activeToken: string | null = null;

function getAppBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(
    /\/$/,
    ""
  );
}

function getMiniAppUrl(): string {
  return `${getAppBaseUrl()}/tg`;
}

function isHttpsUrl(url: string): boolean {
  return url.startsWith("https://");
}

export function buildMainInlineMenu(appBaseUrl?: string): InlineKeyboard {
  const base = (appBaseUrl ?? getAppBaseUrl()).replace(/\/$/, "");
  const miniAppUrl = `${base}/tg`;
  const kb = new InlineKeyboard();
  kb.text("✂️ Записаться", "menu:book");
  if (isHttpsUrl(miniAppUrl)) {
    kb.webApp("📱 Mini App", miniAppUrl);
  }
  kb.row()
    .text("📅 Мои записи", "menu:bookings")
    .text("💈 Мастера", "menu:barbers")
    .row()
    .text("💎 Услуги и цены", "menu:services")
    .text("📍 Контакты", "menu:contacts");
  return kb;
}

function buildMainMenuKeyboard(): Keyboard {
  const miniAppUrl = getMiniAppUrl();
  const kb = new Keyboard();
  if (isHttpsUrl(miniAppUrl)) {
    kb.webApp("✂️ Записаться", miniAppUrl);
  } else {
    kb.text("✂️ Записаться");
  }
  return kb.row().text("📅 Мои записи").text("📍 Контакты").resized();
}

function buildOpenMiniAppInline(): InlineKeyboard {
  const miniAppUrl = getMiniAppUrl();
  const kb = new InlineKeyboard();
  if (isHttpsUrl(miniAppUrl)) {
    kb.webApp("📱 Открыть Mini App", miniAppUrl).row();
  }
  return kb.text("✂️ Записаться", "menu:book").text("🏠 Меню", "menu:home");
}

function welcomeText(): string {
  return [
    "Добро пожаловать в KROM Barbershop · Ташкент ✂️",
    "",
    "Записывайтесь к мастерам за 30 секунд прямо в боте, смотрите цены, переносите визиты и получайте напоминания.",
    "",
    "Выберите действие ниже или просто напишите текстом (например, после подключения ИИ).",
  ].join("\n");
}

function contactsText(): string {
  return [
    "📍 KROM Barbershop",
    "",
    `Адрес: ${CLUB_INFO.address}`,
    `Ориентир: ${CLUB_INFO.metro}`,
    `Часы работы: ${CLUB_INFO.hours}`,
    `Телефон: ${CLUB_INFO.phone}`,
  ].join("\n");
}

async function recalculateBarberRating(barberId: string): Promise<void> {
  const agg = await prisma.review.aggregate({
    where: { barberId, isPublished: true },
    _avg: { rating: true },
    _count: { id: true },
  });
  const count = agg._count.id;
  const avg =
    count > 0 && agg._avg.rating !== null
      ? Math.round(agg._avg.rating * 100) / 100
      : 5.0;

  await prisma.barber.update({
    where: { id: barberId },
    data: { ratingAvg: avg, reviewsCount: count },
  });
}

async function findOwnedBooking(
  bookingId: string,
  telegramUserId: string,
  telegramChatId: string
) {
  const booking = await prisma.booking.findUnique({
    where: { id: bookingId },
    include: {
      client: true,
      barber: { select: { id: true, name: true } },
      service: { select: { id: true, name: true } },
    },
  });
  if (!booking) return null;
  const owns =
    booking.client.telegramUserId === telegramUserId ||
    booking.client.telegramChatId === telegramChatId;
  return owns ? booking : null;
}

async function buildServicesInlineKeyboard(barberId?: string): Promise<InlineKeyboard> {
  const services = await prisma.service.findMany({
    where: {
      isActive: true,
      ...(barberId ? { barbers: { some: { barberId } } } : {}),
    },
    orderBy: { sortOrder: "asc" },
    take: 14,
  });

  const kb = new InlineKeyboard();
  for (const s of services) {
    kb.text(`${s.name} · ${formatPrice(s.priceUzs)}`, `book:svc:${s.id}`).row();
  }
  kb.text("⬅️ Главное меню", "menu:home");
  return kb;
}

async function buildDatesInlineKeyboard(
  serviceId: string,
  barberId: string | undefined,
  backCallback: string
): Promise<{ kb: InlineKeyboard; count: number }> {
  const { dateIso: todayIso } = getTashkentNowParts();
  const [ty, tm, td] = todayIso.split("-").map(Number);
  const kb = new InlineKeyboard();
  let count = 0;

  for (let offset = 0; offset < 12 && count < 6; offset++) {
    const dt = new Date(Date.UTC(ty, tm - 1, td + offset));
    const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
    const res = await getAvailableSlots({ serviceId, barberId, dateIso: iso });
    const first = res.slots.find((s) => s.available);
    if (first) {
      kb.text(`${formatDateRuShort(iso, todayIso)} (от ${first.time})`, `book:date:${iso}`);
      count += 1;
      if (count % 2 === 0) kb.row();
    }
  }
  if (count % 2 === 1) kb.row();
  kb.text("⬅️ Назад", backCallback).text("🏠 Меню", "menu:home");
  return { kb, count };
}

export async function syncTelegramBotMetadata(bot: Bot): Promise<void> {
  await bot.api.setMyCommands([
    { command: "start", description: "Главное меню и запись" },
    { command: "book", description: "Записаться онлайн" },
    { command: "bookings", description: "Мои записи" },
    { command: "services", description: "Услуги и цены" },
    { command: "barbers", description: "Мастера клуба" },
    { command: "contacts", description: "Адрес и контакты" },
  ]);

  await bot.api.setMyShortDescription(
    "KROM Barbershop · Ташкент. Онлайн-запись, управление визитами и напоминания."
  );

  await bot.api.setMyDescription(
    "Мужской клуб стрижки и бритья KROM Barbershop в Ташкенте (ул. Тараса Шевченко, 24). Записывайтесь к мастерам за 30 секунд прямо в боте, переносите визиты и получайте напоминания."
  );

  const miniAppUrl = getMiniAppUrl();
  if (isHttpsUrl(miniAppUrl)) {
    await bot.api.setChatMenuButton({
      menu_button: {
        type: "web_app",
        text: "Записаться",
        web_app: { url: miniAppUrl },
      },
    });
  } else {
    await bot.api.setChatMenuButton({
      menu_button: { type: "commands" },
    });
  }
}

function registerHandlers(bot: Bot) {
  // /start with optional deep link booking_<token>
  bot.command("start", async (ctx) => {
    const chatId = String(ctx.chat.id);
    const tgUserId = ctx.from ? String(ctx.from.id) : "";
    const username = ctx.from?.username ?? undefined;
    const token = parseStartDeepLinkToken(ctx.match);

    if (token) {
      const booking = await prisma.booking.findFirst({
        where: { publicToken: { equals: token, mode: "insensitive" } },
        include: {
          client: true,
          barber: { select: { name: true, grade: true } },
          service: { select: { name: true } },
        },
      });

      if (booking) {
        const existingWithTgUser = tgUserId
          ? await prisma.client.findUnique({ where: { telegramUserId: tgUserId } })
          : null;

        await prisma.client.update({
          where: { id: booking.clientId },
          data: {
            telegramChatId: chatId,
            ...(username ? { telegramUsername: username } : {}),
            ...(tgUserId &&
            (!existingWithTgUser || existingWithTgUser.id === booking.clientId)
              ? { telegramUserId: tgUserId }
              : {}),
          },
        });

        const text = [
          "✅ Уведомления подключены!",
          "",
          `Услуга: ${booking.service.name}`,
          `Мастер: ${booking.barber.name}`,
          `Когда: ${formatTashkentDateTimeRu(booking.startsAt)}`,
          `Стоимость: ${formatPrice(booking.priceUzs)}`,
          `Номер брони: ${booking.publicToken}`,
          "",
          "Мы напомним вам о визите за 24 часа и за 1 час.",
        ].join("\n");

        await ctx.reply(text, {
          reply_markup: buildBookingManageKeyboard(
            booking.id,
            !booking.confirmedByClientAt &&
              booking.status !== BookingStatus.CANCELLED &&
              booking.status !== BookingStatus.COMPLETED
          ),
        });
        await ctx.reply("Главное меню KROM Barbershop:", {
          reply_markup: buildMainInlineMenu(),
        });
        return;
      }
    }

    if (tgUserId) {
      await prisma.client.updateMany({
        where: { telegramUserId: tgUserId },
        data: {
          telegramChatId: chatId,
          ...(username ? { telegramUsername: username } : {}),
        },
      });
    }

    await ctx.reply(welcomeText(), { reply_markup: buildMainInlineMenu() });
  });

  // Quick menu helpers
  const sendServicesList = async (ctx: {
    reply: (text: string, other?: { reply_markup?: InlineKeyboard }) => Promise<unknown>;
  }) => {
    const services = await prisma.service.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    const lines = services.map(
      (s) => `• ${s.name} — ${formatPrice(s.priceUzs)} (${formatDuration(s.durationMin)})`
    );
    const kb = new InlineKeyboard()
      .text("✂️ Записаться", "menu:book")
      .text("🏠 Меню", "menu:home");
    await ctx.reply(["💎 Услуги и цены KROM Barbershop:", "", ...lines].join("\n"), {
      reply_markup: kb,
    });
  };

  const sendBarbersMenu = async (ctx: {
    reply: (text: string, other?: { reply_markup?: InlineKeyboard }) => Promise<unknown>;
  }) => {
    const barbers = await prisma.barber.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: "asc" },
    });
    const kb = new InlineKeyboard();
    for (const b of barbers) {
      kb.text(`${b.name} · ⭐ ${b.ratingAvg.toFixed(1)}`, `book:pickbarber_first:${b.id}`).row();
    }
    kb.text("⬅️ Главное меню", "menu:home");
    await ctx.reply("💈 Выберите мастера, чтобы посмотреть профиль и записаться:", {
      reply_markup: kb,
    });
  };

  const handleMyBookings = async (ctx: {
    chat?: { id: number };
    from?: { id: number };
    reply: (
      text: string,
      other?: { reply_markup?: InlineKeyboard | Keyboard }
    ) => Promise<unknown>;
  }) => {
    const chatId = ctx.chat ? String(ctx.chat.id) : "";
    const tgUserId = ctx.from ? String(ctx.from.id) : "";

    const orClauses = [
      ...(tgUserId ? [{ telegramUserId: tgUserId }] : []),
      ...(chatId ? [{ telegramChatId: chatId }] : []),
    ];

    const bookings =
      orClauses.length > 0
        ? await prisma.booking.findMany({
            where: {
              client: { OR: orClauses },
              status: { in: [BookingStatus.PENDING, BookingStatus.CONFIRMED] },
              endsAt: { gte: new Date() },
            },
            orderBy: { startsAt: "asc" },
            take: 5,
            include: {
              barber: { select: { name: true } },
              service: { select: { name: true } },
            },
          })
        : [];

    if (bookings.length === 0) {
      await ctx.reply("У вас пока нет активных записей.", {
        reply_markup: buildOpenMiniAppInline(),
      });
      return;
    }

    for (const b of bookings) {
      const text = [
        `📅 ${formatTashkentDateTimeRu(b.startsAt)}`,
        `Услуга: ${b.service.name}`,
        `Мастер: ${b.barber.name}`,
        `Стоимость: ${formatPrice(b.priceUzs)}`,
        `Номер: ${b.publicToken}${b.confirmedByClientAt ? " · ✅ Подтверждена" : ""}`,
      ].join("\n");

      await ctx.reply(text, {
        reply_markup: buildBookingManageKeyboard(b.id, !b.confirmedByClientAt),
      });
    }
  };

  bot.command("book", async (ctx) => {
    await clearDialogDraft(String(ctx.chat.id));
    await ctx.reply("✂️ Выберите услугу для записи:", {
      reply_markup: await buildServicesInlineKeyboard(),
    });
  });
  bot.command("services", (ctx) => sendServicesList(ctx));
  bot.command("barbers", (ctx) => sendBarbersMenu(ctx));
  bot.command("bookings", (ctx) => handleMyBookings(ctx));
  bot.hears("📅 Мои записи", (ctx) => handleMyBookings(ctx));

  const handleContacts = async (ctx: {
    reply: (
      text: string,
      other?: { reply_markup?: InlineKeyboard }
    ) => Promise<unknown>;
  }) => {
    await ctx.reply(contactsText(), { reply_markup: buildOpenMiniAppInline() });
  };

  bot.command("contacts", (ctx) => handleContacts(ctx));
  bot.hears("📍 Контакты", (ctx) => handleContacts(ctx));
  bot.hears("✂️ Записаться", async (ctx) => {
    await clearDialogDraft(String(ctx.chat.id));
    await ctx.reply("✂️ Выберите услугу для записи:", {
      reply_markup: await buildServicesInlineKeyboard(),
    });
  });

  // Callback actions: menu / inline booking / manage / review / AI alternatives
  bot.on("callback_query:data", async (ctx) => {
    const data = ctx.callbackQuery.data;
    const chatId = ctx.chat ? String(ctx.chat.id) : "";
    const tgUserId = String(ctx.from.id);

    try {
      // ===== MAIN INLINE MENU =====
      if (data === "menu:home") {
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(welcomeText(), {
          reply_markup: buildMainInlineMenu(),
        });
        return;
      }

      if (data === "menu:book") {
        await clearDialogDraft(chatId);
        await ctx.answerCallbackQuery();
        await ctx.editMessageText("✂️ Выберите услугу для записи:", {
          reply_markup: await buildServicesInlineKeyboard(),
        });
        return;
      }

      if (data === "menu:services") {
        const services = await prisma.service.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
        });
        const lines = services.map(
          (s) => `• ${s.name} — ${formatPrice(s.priceUzs)} (${formatDuration(s.durationMin)})`
        );
        const kb = new InlineKeyboard()
          .text("✂️ Записаться", "menu:book")
          .text("🏠 Меню", "menu:home");
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          ["💎 Услуги и цены KROM Barbershop:", "", ...lines].join("\n"),
          { reply_markup: kb }
        );
        return;
      }

      if (data === "menu:barbers") {
        const barbers = await prisma.barber.findMany({
          where: { isActive: true },
          orderBy: { sortOrder: "asc" },
        });
        const kb = new InlineKeyboard();
        for (const b of barbers) {
          kb.text(`${b.name} · ⭐ ${b.ratingAvg.toFixed(1)}`, `book:pickbarber_first:${b.id}`).row();
        }
        kb.text("⬅️ Главное меню", "menu:home");
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          "💈 Выберите мастера, чтобы посмотреть профиль и записаться:",
          { reply_markup: kb }
        );
        return;
      }

      if (data === "menu:bookings") {
        await ctx.answerCallbackQuery();
        await handleMyBookings(ctx);
        return;
      }

      if (data === "menu:contacts") {
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(contactsText(), {
          reply_markup: buildOpenMiniAppInline(),
        });
        return;
      }

      // ===== INLINE BOOKING FLOW =====
      if (data.startsWith("book:pickbarber_first:")) {
        const barberId = data.replace("book:pickbarber_first:", "");
        const barber = await prisma.barber.findUnique({ where: { id: barberId } });
        if (!barber || !barber.isActive) {
          await ctx.answerCallbackQuery({ text: "Мастер не найден", show_alert: true });
          return;
        }
        const kb = new InlineKeyboard()
          .text(`✂️ Записаться к ${barber.firstName}`, `book:frombarber:${barber.id}`)
          .row()
          .text("⬅️ Все мастера", "menu:barbers")
          .text("🏠 Меню", "menu:home");

        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          [
            `💈 ${barber.name}`,
            `${barber.grade} · Стаж ${barber.experienceYears} лет · ⭐ ${barber.ratingAvg.toFixed(1)} (${barber.reviewsCount} отз.)`,
            "",
            barber.bio,
            "",
            `«${barber.approachQuote}»`,
          ].join("\n"),
          { reply_markup: kb }
        );
        return;
      }

      if (data.startsWith("book:frombarber:")) {
        const barberId = data.replace("book:frombarber:", "");
        const barber = await prisma.barber.findUnique({
          where: { id: barberId },
          select: { id: true, name: true },
        });
        if (!barber) {
          await ctx.answerCallbackQuery({ text: "Мастер не найден", show_alert: true });
          return;
        }
        const { messages } = await loadDialogSession(chatId);
        await saveDialogSession(chatId, messages, {
          barberId: barber.id,
          barberName: barber.name,
        });
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(`✂️ Выберите услугу у мастера ${barber.name}:`, {
          reply_markup: await buildServicesInlineKeyboard(barber.id),
        });
        return;
      }

      if (data.startsWith("book:svc:")) {
        const serviceId = data.replace("book:svc:", "");
        const service = await prisma.service.findUnique({ where: { id: serviceId } });
        if (!service || !service.isActive) {
          await ctx.answerCallbackQuery({ text: "Услуга не найдена", show_alert: true });
          return;
        }

        const { messages, draft } = await loadDialogSession(chatId);
        await saveDialogSession(chatId, messages, {
          ...draft,
          serviceId: service.id,
          serviceName: service.name,
        });

        // If barber already selected via profile -> jump straight to dates
        if (draft.barberId) {
          const { kb, count } = await buildDatesInlineKeyboard(
            service.id,
            draft.barberId,
            `book:frombarber:${draft.barberId}`
          );
          await ctx.answerCallbackQuery();
          await ctx.editMessageText(
            count > 0
              ? `📅 Выберите дату для «${service.name}» (${draft.barberName ?? "мастер"}):`
              : "К сожалению, в ближайшие 12 дней свободных окон нет.",
            { reply_markup: kb }
          );
          return;
        }

        const barbers = await prisma.barber.findMany({
          where: {
            isActive: true,
            services: { some: { serviceId: service.id } },
          },
          orderBy: { sortOrder: "asc" },
        });
        const kb = new InlineKeyboard()
          .text("🎲 Любой свободный мастер", "book:barber:any")
          .row();
        for (const b of barbers) {
          kb.text(`${b.name} (${b.grade})`, `book:barber:${b.id}`).row();
        }
        kb.text("⬅️ Услуги", "menu:book");

        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          `💈 Услуга: ${service.name} (${formatPrice(service.priceUzs)})\n\nВыберите мастера:`,
          { reply_markup: kb }
        );
        return;
      }

      if (data.startsWith("book:barber:")) {
        const raw = data.replace("book:barber:", "");
        const { messages, draft } = await loadDialogSession(chatId);
        if (!draft.serviceId) {
          await ctx.answerCallbackQuery({ text: "Сначала выберите услугу", show_alert: true });
          return;
        }
        const barberId = raw === "any" ? undefined : raw;
        let barberName = "Любой свободный мастер";
        if (barberId) {
          const b = await prisma.barber.findUnique({
            where: { id: barberId },
            select: { name: true },
          });
          barberName = b?.name ?? "Мастер";
        }

        await saveDialogSession(chatId, messages, {
          ...draft,
          barberId,
          barberName,
        });

        const { kb, count } = await buildDatesInlineKeyboard(
          draft.serviceId,
          barberId,
          `book:svc:${draft.serviceId}`
        );
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          count > 0
            ? `📅 ${draft.serviceName ?? "Услуга"} · ${barberName}\n\nВыберите удобную дату:`
            : "К сожалению, в ближайшие 12 дней свободных окон нет.",
          { reply_markup: kb }
        );
        return;
      }

      if (data.startsWith("book:date:")) {
        const dateIso = data.replace("book:date:", "");
        const { messages, draft } = await loadDialogSession(chatId);
        if (!draft.serviceId) {
          await ctx.answerCallbackQuery({ text: "Сначала выберите услугу", show_alert: true });
          return;
        }
        await saveDialogSession(chatId, messages, { ...draft, dateIso });

        const res = await getAvailableSlots({
          serviceId: draft.serviceId,
          barberId: draft.barberId,
          dateIso,
        });
        const freeTimes = res.slots
          .filter((s) => s.available)
          .map((s) => s.time)
          .slice(0, 12);

        const kb = new InlineKeyboard();
        freeTimes.forEach((t, idx) => {
          kb.text(t, `book:time:${t.replace(":", "")}`);
          if ((idx + 1) % 3 === 0 && idx + 1 < freeTimes.length) kb.row();
        });
        if (freeTimes.length > 0) kb.row();
        kb.text(
          "⬅️ Другая дата",
          `book:barber:${draft.barberId ?? "any"}`
        ).text("🏠 Меню", "menu:home");

        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          freeTimes.length > 0
            ? `⏰ Выберите время на ${formatDateRuShort(dateIso)}:`
            : `На ${formatDateRuShort(dateIso)} свободных окон нет.`,
          { reply_markup: kb }
        );
        return;
      }

      if (data.startsWith("book:time:")) {
        const hhmm = data.replace("book:time:", "");
        const time = hhmm.length === 4 ? `${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}` : "";
        const { messages, draft } = await loadDialogSession(chatId);
        if (!draft.serviceId || !draft.dateIso || !time) {
          await ctx.answerCallbackQuery({
            text: "Черновик устарел. Начните запись заново.",
            show_alert: true,
          });
          return;
        }

        const knownClient = await prisma.client.findFirst({
          where: { OR: [{ telegramUserId: tgUserId }, { telegramChatId: chatId }] },
          select: { name: true, phone: true },
        });
        const phone = draft.clientPhone || knownClient?.phone || "";
        const name = draft.clientName || knownClient?.name || ctx.from.first_name;

        if (!phone) {
          await saveDialogSession(chatId, messages, { ...draft, time });
          await ctx.answerCallbackQuery({ text: `Выбрано ${time}` });
          await ctx.editMessageText(
            [
              `📝 Почти готово!`,
              `Услуга: ${draft.serviceName ?? ""}`,
              `Мастер: ${draft.barberName ?? "Любой свободный"}`,
              `Дата и время: ${formatDateRuShort(draft.dateIso)} в ${time}`,
              "",
              "Отправьте ваш номер телефона ответным сообщением (например, +998901234567), чтобы подтвердить запись.",
            ].join("\n")
          );
          return;
        }

        if (isPaycomConfigured()) {
          await saveDialogSession(chatId, messages, { ...draft, time });
          const kb = new InlineKeyboard()
            .text("💳 Оплатить сейчас (Payme)", "book:paymethod:paycom")
            .row()
            .text("💵 Оплатить в клубе", "book:paymethod:onsite")
            .row()
            .text("⬅️ Другое время", `book:date:${draft.dateIso}`);
          await ctx.answerCallbackQuery();
          await ctx.editMessageText(
            [
              "Выберите способ оплаты:",
              `Услуга: ${draft.serviceName ?? ""}`,
              `Мастер: ${draft.barberName ?? "Любой свободный"}`,
              `Время: ${formatDateRuShort(draft.dateIso)} в ${time}`,
            ].join("\n"),
            { reply_markup: kb }
          );
          return;
        }

        try {
          const created = await createBooking({
            serviceId: draft.serviceId,
            barberId: draft.barberId,
            dateIso: draft.dateIso,
            time,
            clientName: name,
            clientPhone: phone,
            source: BookingSource.TELEGRAM,
            telegramUserId: tgUserId,
            telegramChatId: chatId,
            telegramUsername: ctx.from.username,
          });
          await clearDialogDraft(chatId);
          await ctx.answerCallbackQuery({ text: "Запись подтверждена!" });
          await ctx.editMessageText(formatBookingSuccessMessage(created.booking), {
            reply_markup: buildBookingManageKeyboard(created.booking.id, false),
          });
        } catch (err) {
          if (err instanceof BookingConflictError) {
            await ctx.answerCallbackQuery({
              text: "Этот слот только что заняли. Выберите другое время.",
              show_alert: true,
            });
            return;
          }
          throw err;
        }
        return;
      }

      if (data === "book:paymethod:paycom" || data === "book:paymethod:onsite") {
        const usePaycom = data.endsWith(":paycom") && isPaycomConfigured();
        const { draft } = await loadDialogSession(chatId);
        if (!draft.serviceId || !draft.dateIso || !draft.time) {
          await ctx.answerCallbackQuery({
            text: "Черновик устарел. Начните запись заново.",
            show_alert: true,
          });
          return;
        }
        const knownClient = await prisma.client.findFirst({
          where: { OR: [{ telegramUserId: tgUserId }, { telegramChatId: chatId }] },
          select: { name: true, phone: true },
        });
        const phone = draft.clientPhone || knownClient?.phone || "";
        const name = draft.clientName || knownClient?.name || ctx.from.first_name;
        if (!phone) {
          await ctx.answerCallbackQuery({
            text: "Укажите номер телефона в чате",
            show_alert: true,
          });
          return;
        }

        try {
          const created = await createBooking({
            serviceId: draft.serviceId,
            barberId: draft.barberId,
            dateIso: draft.dateIso,
            time: draft.time,
            clientName: name,
            clientPhone: phone,
            source: BookingSource.TELEGRAM,
            telegramUserId: tgUserId,
            telegramChatId: chatId,
            telegramUsername: ctx.from.username,
            paymentMethod: usePaycom ? "PAYCOM" : "ON_SITE",
          });
          await clearDialogDraft(chatId);

          if (usePaycom) {
            await ctx.answerCallbackQuery({ text: "Счёт отправлен" });
            await ctx.editMessageText(
              `⏳ Слот зарезервирован на 10 минут (бронь ${created.booking.publicToken}). Оплатите счёт Payme ниже:`
            );
            const sent = await sendPaycomInvoiceToChat({
              chatId,
              bookingId: created.booking.id,
            });
            if (!sent.ok) {
              await ctx.reply(sent.error);
            }
          } else {
            await ctx.answerCallbackQuery({ text: "Запись подтверждена!" });
            await ctx.editMessageText(formatBookingSuccessMessage(created.booking), {
              reply_markup: buildBookingManageKeyboard(created.booking.id, false),
            });
          }
        } catch (err) {
          if (err instanceof BookingConflictError) {
            await ctx.answerCallbackQuery({
              text: "Этот слот только что заняли. Выберите другое время.",
              show_alert: true,
            });
            return;
          }
          throw err;
        }
        return;
      }

      // ===== PAYMENT CALLBACKS =====
      if (data.startsWith("pay:onsite:")) {
        const bookingId = data.replace("pay:onsite:", "");
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (!booking) {
          await ctx.answerCallbackQuery({ text: "Запись не найдена", show_alert: true });
          return;
        }
        if (booking.paymentStatus === PaymentStatus.PAID) {
          await ctx.answerCallbackQuery({ text: "Запись уже оплачена", show_alert: true });
          return;
        }
        const updated = await prisma.booking.update({
          where: { id: booking.id },
          data: {
            status: BookingStatus.CONFIRMED,
            paymentStatus: PaymentStatus.UNPAID,
            paymentProvider: null,
            expiresAt: null,
          },
          include: {
            barber: { select: { name: true } },
            service: { select: { name: true } },
          },
        });
        void notifyBookingCreated(updated.id).catch(() => {});
        await ctx.answerCallbackQuery({ text: "Выбрана оплата в клубе" });
        await ctx.reply(
          [
            "✅ Запись подтверждена с оплатой в клубе!",
            "",
            `Услуга: ${updated.service.name}`,
            `Мастер: ${updated.barber.name}`,
            `Когда: ${formatTashkentDateTimeRu(updated.startsAt)}`,
            `Номер брони: ${updated.publicToken}`,
          ].join("\n"),
          { reply_markup: buildBookingManageKeyboard(updated.id, false) }
        );
        return;
      }

      if (data.startsWith("pay:retry:")) {
        const bookingId = data.replace("pay:retry:", "");
        await releaseExpiredPendingBookings().catch(() => {});
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (
          !booking ||
          booking.status !== BookingStatus.PENDING ||
          booking.paymentStatus !== PaymentStatus.PENDING
        ) {
          await ctx.answerCallbackQuery({
            text: "Срок резерва истёк. Выберите новое время.",
            show_alert: true,
          });
          await ctx.reply("Срок резерва истёк. Выберите новое свободное время:", {
            reply_markup: buildOpenMiniAppInline(),
          });
          return;
        }
        await ctx.answerCallbackQuery({ text: "Отправляем счёт..." });
        const sent = await sendPaycomInvoiceToChat({ chatId, bookingId: booking.id });
        if (!sent.ok) {
          await ctx.reply(sent.error);
        }
        return;
      }

      // ===== BOOKING MANAGEMENT =====
      if (data.startsWith("bk:confirm:")) {
        const bookingId = data.replace("bk:confirm:", "");
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (!booking) {
          await ctx.answerCallbackQuery({ text: "Запись не найдена", show_alert: true });
          return;
        }
        await prisma.booking.update({
          where: { id: booking.id },
          data: { confirmedByClientAt: new Date(), status: BookingStatus.CONFIRMED },
        });
        await ctx.answerCallbackQuery({ text: "Визит подтверждён!" });
        await ctx.editMessageText(
          [
            "✅ Визит подтверждён!",
            "",
            `Услуга: ${booking.service.name}`,
            `Мастер: ${booking.barber.name}`,
            `Когда: ${formatTashkentDateTimeRu(booking.startsAt)}`,
            `Номер брони: ${booking.publicToken}`,
          ].join("\n"),
          { reply_markup: buildBookingManageKeyboard(booking.id, false) }
        );
        return;
      }

      if (data.startsWith("bk:cancel:")) {
        const bookingId = data.replace("bk:cancel:", "");
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (!booking) {
          await ctx.answerCallbackQuery({ text: "Запись не найдена", show_alert: true });
          return;
        }
        await cancelBooking(booking.id);
        await ctx.answerCallbackQuery({ text: "Запись отменена" });
        await ctx.editMessageText(
          `❌ Запись ${booking.publicToken} отменена.\n\nБудем рады видеть вас снова!`,
          { reply_markup: buildOpenMiniAppInline() }
        );
        return;
      }

      if (data.startsWith("bk:resched:")) {
        const bookingId = data.replace("bk:resched:", "");
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (
          !booking ||
          booking.status === BookingStatus.CANCELLED ||
          booking.status === BookingStatus.COMPLETED
        ) {
          await ctx.answerCallbackQuery({
            text: "Эту запись нельзя перенести",
            show_alert: true,
          });
          return;
        }

        const { dateIso: todayIso } = getTashkentNowParts();
        const [ty, tm, td] = todayIso.split("-").map(Number);
        const kb = new InlineKeyboard();
        let added = 0;

        for (let offset = 0; offset < 10 && added < 6; offset++) {
          const dt = new Date(Date.UTC(ty, tm - 1, td + offset));
          const dateIso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
          const res = await getAvailableSlotsForBarber({
            barberId: booking.barberId,
            durationMin: booking.durationMin,
            dateIso,
          });
          if (res.slots.some((s) => s.available)) {
            kb.text(
              formatDateRuShort(dateIso, todayIso),
              `bk:rdate:${booking.id}:${dateIso}`
            );
            added += 1;
            if (added % 2 === 0) kb.row();
          }
        }

        await ctx.answerCallbackQuery();
        if (added === 0) {
          await ctx.editMessageText(
            "К сожалению, у мастера нет свободных окон в ближайшие 10 дней.",
            { reply_markup: buildOpenMiniAppInline() }
          );
          return;
        }

        await ctx.editMessageText(
          `🔄 Выберите новую дату для «${booking.service.name}» (${booking.barber.name}):`,
          { reply_markup: kb }
        );
        return;
      }

      if (data.startsWith("bk:rdate:")) {
        const [, , bookingId, dateIso] = data.split(":");
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (!booking || !dateIso) {
          await ctx.answerCallbackQuery({ text: "Запись не найдена", show_alert: true });
          return;
        }

        const res = await getAvailableSlotsForBarber({
          barberId: booking.barberId,
          durationMin: booking.durationMin,
          dateIso,
        });
        const freeSlots = res.slots.filter((s) => s.available).slice(0, 12);
        const kb = new InlineKeyboard();
        freeSlots.forEach((s, idx) => {
          kb.text(s.time, `bk:rtime:${booking.id}:${dateIso}:${s.time.replace(":", "")}`);
          if ((idx + 1) % 3 === 0) kb.row();
        });
        kb.row().text("⬅️ Другая дата", `bk:resched:${booking.id}`);

        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          `Выберите свободное время на ${formatDateRuShort(dateIso)}:`,
          { reply_markup: kb }
        );
        return;
      }

      if (data.startsWith("bk:rtime:")) {
        const [, , bookingId, dateIso, hhmmRaw] = data.split(":");
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (!booking || !dateIso || !hhmmRaw || hhmmRaw.length !== 4) {
          await ctx.answerCallbackQuery({ text: "Некорректные данные", show_alert: true });
          return;
        }
        const time = `${hhmmRaw.slice(0, 2)}:${hhmmRaw.slice(2, 4)}`;

        try {
          const updated = await rescheduleBooking({
            bookingId: booking.id,
            dateIso,
            time,
          });
          await ctx.answerCallbackQuery({ text: "Запись перенесена!" });
          await ctx.editMessageText(
            [
              "✅ Запись успешно перенесена!",
              "",
              `Услуга: ${updated.service.name}`,
              `Мастер: ${updated.barber.name}`,
              `Новое время: ${formatTashkentDateTimeRu(new Date(updated.startsAt))}`,
              `Номер брони: ${updated.publicToken}`,
            ].join("\n"),
            { reply_markup: buildBookingManageKeyboard(updated.id, false) }
          );
        } catch (err) {
          if (err instanceof BookingConflictError) {
            await ctx.answerCallbackQuery({
              text: "Этот слот только что заняли. Выберите другой.",
              show_alert: true,
            });
            return;
          }
          throw err;
        }
        return;
      }

      // ===== REVIEWS =====
      if (data.startsWith("rev:rate:")) {
        const [, , bookingId, ratingStr] = data.split(":");
        const rating = Number(ratingStr);
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (!booking || !Number.isInteger(rating) || rating < 1 || rating > 5) {
          await ctx.answerCallbackQuery({ text: "Запись не найдена", show_alert: true });
          return;
        }

        await prisma.review.upsert({
          where: { bookingId: booking.id },
          update: { rating },
          create: {
            bookingId: booking.id,
            barberId: booking.barberId,
            clientId: booking.clientId,
            authorName: booking.client.name,
            rating,
            comment: "",
            serviceName: booking.service.name,
            isPublished: true,
          },
        });
        await recalculateBarberRating(booking.barberId);

        const kb = new InlineKeyboard().text("Пропустить", `rev:skip:${booking.id}`);
        await ctx.answerCallbackQuery({ text: `Спасибо за оценку ${rating}/5!` });
        await ctx.editMessageText(
          `Спасибо за оценку ${"⭐".repeat(rating)}!\n\nНапишите короткий отзыв в ответном сообщении или нажмите «Пропустить».`,
          { reply_markup: kb }
        );
        return;
      }

      if (data.startsWith("rev:skip:")) {
        const bookingId = data.replace("rev:skip:", "");
        const booking = await findOwnedBooking(bookingId, tgUserId, chatId);
        if (booking) {
          await prisma.review.updateMany({
            where: { bookingId: booking.id, comment: "" },
            data: { comment: "Оценка без комментария" },
          });
        }
        await ctx.answerCallbackQuery({ text: "Готово!" });
        await ctx.editMessageText("Спасибо за вашу оценку! Ждём вас снова в KROM Barbershop.");
        return;
      }

      // ===== AI BOOKING ALTERNATIVE INLINE CALLBACKS =====
      if (data.startsWith("ai:picktime:")) {
        const hhmm = data.replace("ai:picktime:", "");
        const time =
          hhmm.length === 4 ? `${hhmm.slice(0, 2)}:${hhmm.slice(2, 4)}` : "";
        const { messages, draft } = await loadDialogSession(chatId);
        if (!draft.serviceId || !draft.dateIso || !time) {
          await ctx.answerCallbackQuery({
            text: "Черновик устарел. Напишите запрос ещё раз.",
            show_alert: true,
          });
          return;
        }

        const knownClient = await prisma.client.findFirst({
          where: { OR: [{ telegramUserId: tgUserId }, { telegramChatId: chatId }] },
          select: { name: true, phone: true },
        });
        const phone = draft.clientPhone || knownClient?.phone || "";
        const name = draft.clientName || knownClient?.name || ctx.from.first_name;

        if (!phone) {
          await saveDialogSession(chatId, messages, { ...draft, time });
          await ctx.answerCallbackQuery({ text: `Выбрано время ${time}` });
          await ctx.editMessageText(
            `Выбрано время ${formatDateRuShort(draft.dateIso)} в ${time}.\n\nОтправьте ваш номер телефона в формате +998901234567, чтобы подтвердить запись.`
          );
          return;
        }

        try {
          const created = await createBooking({
            serviceId: draft.serviceId,
            barberId: draft.barberId,
            dateIso: draft.dateIso,
            time,
            clientName: name,
            clientPhone: phone,
            source: BookingSource.TELEGRAM,
            telegramUserId: tgUserId,
            telegramChatId: chatId,
            telegramUsername: ctx.from.username,
          });
          await clearDialogDraft(chatId);
          await ctx.answerCallbackQuery({ text: "Запись создана!" });
          await ctx.editMessageText(formatBookingSuccessMessage(created.booking), {
            reply_markup: buildBookingManageKeyboard(created.booking.id, false),
          });
        } catch (err) {
          if (err instanceof BookingConflictError && draft.barberId) {
            const detailed = await checkBarberAvailabilityDetailed({
              barberId: draft.barberId,
              serviceId: draft.serviceId,
              dateIso: draft.dateIso,
              requestedTime: time,
            });
            await ctx.answerCallbackQuery({
              text: "Этот слот уже заняли. Выберите другой.",
              show_alert: true,
            });
            if (detailed) {
              await ctx.editMessageText(
                `${detailed.messageRu}\nВыберите другое время или мастера:`,
                {
                  reply_markup: buildAlternativesKeyboard({
                    sameDayAlternatives: detailed.sameDayAlternatives,
                    hasOtherDays: detailed.alternativeDates.length > 0,
                    hasOtherBarbers: detailed.alternativeBarbers.length > 0,
                  }),
                }
              );
            }
            return;
          }
          throw err;
        }
        return;
      }

      if (data === "ai:altdays") {
        const { draft } = await loadDialogSession(chatId);
        if (!draft.serviceId || !draft.dateIso) {
          await ctx.answerCallbackQuery({
            text: "Сначала напишите, на какую услугу хотите записаться.",
            show_alert: true,
          });
          return;
        }
        const { dateIso: todayIso } = getTashkentNowParts();
        const kb = new InlineKeyboard();
        if (draft.barberId) {
          const detailed = await checkBarberAvailabilityDetailed({
            barberId: draft.barberId,
            serviceId: draft.serviceId,
            dateIso: draft.dateIso,
            requestedTime: draft.time,
          });
          const altDates = detailed?.alternativeDates ?? [];
          altDates.forEach((d, idx) => {
            kb.text(`${d.label} (${d.firstSlot})`, `ai:pickday:${d.dateIso}`);
            if ((idx + 1) % 2 === 0 && idx + 1 < altDates.length) kb.row();
          });
          await ctx.answerCallbackQuery();
          await ctx.editMessageText(
            altDates.length > 0
              ? `📅 Выберите другой день${draft.barberName ? ` у мастера ${draft.barberName}` : ""}:`
              : "Свободных дат в ближайшие 14 дней не найдено.",
            { reply_markup: altDates.length > 0 ? kb : buildOpenMiniAppInline() }
          );
        } else {
          const [ty, tm, td] = todayIso.split("-").map(Number);
          for (let i = 0; i < 6; i++) {
            const dt = new Date(Date.UTC(ty, tm - 1, td + i));
            const iso = `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
            kb.text(formatDateRuShort(iso, todayIso), `ai:pickday:${iso}`);
            if ((i + 1) % 2 === 0 && i + 1 < 6) kb.row();
          }
          await ctx.answerCallbackQuery();
          await ctx.editMessageText("📅 Выберите другую дату:", { reply_markup: kb });
        }
        return;
      }

      if (data.startsWith("ai:pickday:")) {
        const dateIso = data.replace("ai:pickday:", "");
        const { messages, draft } = await loadDialogSession(chatId);
        if (!draft.serviceId) {
          await ctx.answerCallbackQuery({ text: "Черновик не найден", show_alert: true });
          return;
        }
        await saveDialogSession(chatId, messages, { ...draft, dateIso });

        const slotsRes = await getAvailableSlots({
          serviceId: draft.serviceId,
          barberId: draft.barberId,
          dateIso,
        });
        const freeTimes = slotsRes.slots
          .filter((s) => s.available)
          .map((s) => s.time)
          .slice(0, 9);

        const kb = new InlineKeyboard();
        freeTimes.forEach((time, idx) => {
          kb.text(time, `ai:picktime:${time.replace(":", "")}`);
          if ((idx + 1) % 3 === 0 && idx + 1 < freeTimes.length) kb.row();
        });
        kb.row().text("⬅️ Другие даты", "ai:altdays");

        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          freeTimes.length > 0
            ? `Свободное время на ${formatDateRuShort(dateIso)}:`
            : `На ${formatDateRuShort(dateIso)} свободных окон нет.`,
          { reply_markup: kb }
        );
        return;
      }

      if (data === "ai:altbarbers") {
        const { draft } = await loadDialogSession(chatId);
        if (!draft.serviceId || !draft.dateIso) {
          await ctx.answerCallbackQuery({
            text: "Сначала выберите услугу и дату.",
            show_alert: true,
          });
          return;
        }
        const barbers = await prisma.barber.findMany({
          where: {
            isActive: true,
            ...(draft.barberId ? { id: { not: draft.barberId } } : {}),
            services: { some: { serviceId: draft.serviceId } },
          },
          orderBy: { sortOrder: "asc" },
          include: { services: { where: { serviceId: draft.serviceId } } },
        });
        const kb = new InlineKeyboard();
        let added = 0;
        for (const b of barbers) {
          const res = await getAvailableSlots({
            serviceId: draft.serviceId,
            barberId: b.id,
            dateIso: draft.dateIso,
          });
          const freeSlots = res.slots.filter((s) => s.available);
          if (freeSlots.length === 0) continue;
          const exactFree = draft.time
            ? freeSlots.some((s) => s.time === draft.time)
            : false;
          const label = exactFree
            ? `${b.name} (${draft.time})`
            : `${b.name} (от ${freeSlots[0].time})`;
          kb.text(label, `ai:pickbarber:${b.id}`).row();
          added += 1;
          if (added >= 6) break;
        }
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          added > 0
            ? `💈 Свободные мастера на ${formatDateRuShort(draft.dateIso)}:`
            : `На ${formatDateRuShort(draft.dateIso)} других свободных мастеров нет.`,
          { reply_markup: added > 0 ? kb : buildOpenMiniAppInline() }
        );
        return;
      }

      if (data.startsWith("ai:pickbarber:")) {
        const barberId = data.replace("ai:pickbarber:", "");
        const { messages, draft } = await loadDialogSession(chatId);
        if (!draft.serviceId || !draft.dateIso) {
          await ctx.answerCallbackQuery({ text: "Черновик не найден", show_alert: true });
          return;
        }

        const barber = await prisma.barber.findUnique({
          where: { id: barberId },
          select: { id: true, name: true },
        });
        if (!barber) {
          await ctx.answerCallbackQuery({ text: "Мастер не найден", show_alert: true });
          return;
        }

        const nextDraft = { ...draft, barberId: barber.id, barberName: barber.name };
        await saveDialogSession(chatId, messages, nextDraft);

        const detailed = await checkBarberAvailabilityDetailed({
          barberId: barber.id,
          serviceId: draft.serviceId,
          dateIso: draft.dateIso,
          requestedTime: draft.time,
        });
        if (detailed && detailed.available && draft.time) {
          const knownClient = await prisma.client.findFirst({
            where: { OR: [{ telegramUserId: tgUserId }, { telegramChatId: chatId }] },
            select: { name: true, phone: true },
          });
          const phone = draft.clientPhone || knownClient?.phone || "";
          if (!phone) {
            await ctx.answerCallbackQuery({ text: `Выбран мастер ${barber.name}` });
            await ctx.editMessageText(
              `Выбран мастер ${barber.name} на ${formatDateRuShort(draft.dateIso)} в ${draft.time}.\n\nОтправьте ваш номер телефона в формате +998901234567 для подтверждения записи.`
            );
            return;
          }
          const created = await createBooking({
            serviceId: draft.serviceId,
            barberId: barber.id,
            dateIso: draft.dateIso,
            time: draft.time,
            clientName: draft.clientName || knownClient?.name || ctx.from.first_name,
            clientPhone: phone,
            source: BookingSource.TELEGRAM,
            telegramUserId: tgUserId,
            telegramChatId: chatId,
            telegramUsername: ctx.from.username,
          });
          await clearDialogDraft(chatId);
          await ctx.answerCallbackQuery({ text: "Запись создана!" });
          await ctx.editMessageText(formatBookingSuccessMessage(created.booking), {
            reply_markup: buildBookingManageKeyboard(created.booking.id, false),
          });
          return;
        }

        const kb = buildAlternativesKeyboard({
          sameDayAlternatives: detailed?.sameDayAlternatives ?? [],
          hasOtherDays: (detailed?.alternativeDates.length ?? 0) > 0,
          hasOtherBarbers: (detailed?.alternativeBarbers.length ?? 0) > 0,
        });
        await ctx.answerCallbackQuery();
        await ctx.editMessageText(
          `Выберите свободное время у мастера ${barber.name} на ${formatDateRuShort(draft.dateIso)}:`,
          { reply_markup: kb }
        );
        return;
      }

      await ctx.answerCallbackQuery();
    } catch (err) {
      console.error("Telegram callback error:", err);
      await ctx.answerCallbackQuery({
        text: "Произошла ошибка. Попробуйте позже.",
        show_alert: true,
      });
    }
  });

  // Telegram Payments: pre-checkout validation
  bot.on("pre_checkout_query", async (ctx) => {
    const query = ctx.preCheckoutQuery;
    const bookingId = parsePaycomInvoicePayload(query.invoice_payload);
    if (!bookingId) {
      await ctx.answerPreCheckoutQuery(false, "Некорректный идентификатор брони.");
      return;
    }

    await releaseExpiredPendingBookings().catch(() => {});
    const booking = await prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        status: true,
        paymentStatus: true,
        priceUzs: true,
        paymentAmountUzs: true,
        expiresAt: true,
      },
    });

    const validation = validatePreCheckout({
      booking,
      currency: query.currency,
      totalAmountTiyin: query.total_amount,
    });

    if (!validation.ok) {
      await ctx.answerPreCheckoutQuery(false, validation.errorMessage);
      return;
    }

    await ctx.answerPreCheckoutQuery(true);
  });

  // Telegram Payments: successful payment receipt
  bot.on("message:successful_payment", async (ctx) => {
    const payment = ctx.message.successful_payment;
    const bookingId = parsePaycomInvoicePayload(payment.invoice_payload);
    if (!bookingId) return;

    const updated = await completePaycomPayment({
      bookingId,
      telegramPaymentChargeId: payment.telegram_payment_charge_id,
      providerPaymentChargeId: payment.provider_payment_charge_id,
    });

    if (!updated) {
      await ctx.reply(
        "Оплата получена, но запись не найдена. Пожалуйста, свяжитесь с администратором клуба."
      );
      return;
    }

    await ctx.reply(
      formatPaymentReceiptMessage(updated, payment.provider_payment_charge_id),
      { reply_markup: buildBookingManageKeyboard(updated.id, false) }
    );
  });

  // Free text message: review comment -> draft phone -> AI agent -> inline menu
  bot.on("message:text", async (ctx) => {
    const text = ctx.message.text.trim();
    if (
      text.startsWith("/") ||
      text === "📅 Мои записи" ||
      text === "📍 Контакты" ||
      text === "✂️ Записаться"
    ) {
      return;
    }

    const chatId = String(ctx.chat.id);
    const tgUserId = String(ctx.from.id);
    const thirtyMinAgo = new Date(Date.now() - 30 * 60 * 1000);

    const pendingReview = await prisma.review.findFirst({
      where: {
        comment: "",
        createdAt: { gte: thirtyMinAgo },
        client: {
          OR: [{ telegramUserId: tgUserId }, { telegramChatId: chatId }],
        },
      },
      orderBy: { createdAt: "desc" },
    });

    if (pendingReview) {
      await prisma.review.update({
        where: { id: pendingReview.id },
        data: { comment: text.slice(0, 1000) },
      });
      await ctx.reply("Спасибо за отзыв! Ваше мнение очень важно для команды KROM. ✨");
      return;
    }

    // Complete pending draft if user just sent a phone number
    const { draft } = await loadDialogSession(chatId);
    const digits = text.replace(/\D/g, "");
    if (draft.serviceId && draft.dateIso && draft.time && digits.length >= 9 && digits.length <= 13) {
      try {
        const created = await createBooking({
          serviceId: draft.serviceId,
          barberId: draft.barberId,
          dateIso: draft.dateIso,
          time: draft.time,
          clientName: draft.clientName || ctx.from.first_name,
          clientPhone: text,
          source: BookingSource.TELEGRAM,
          telegramUserId: tgUserId,
          telegramChatId: chatId,
          telegramUsername: ctx.from.username,
        });
        await clearDialogDraft(chatId);
        await ctx.reply(formatBookingSuccessMessage(created.booking), {
          reply_markup: buildBookingManageKeyboard(created.booking.id, false),
        });
        return;
      } catch (err) {
        if (err instanceof BookingConflictError && draft.barberId) {
          const detailed = await checkBarberAvailabilityDetailed({
            barberId: draft.barberId,
            serviceId: draft.serviceId,
            dateIso: draft.dateIso,
            requestedTime: draft.time,
          });
          await ctx.reply(
            `${detailed?.messageRu ?? err.message}\nВыберите альтернативу:`,
            {
              reply_markup: detailed
                ? buildAlternativesKeyboard({
                    sameDayAlternatives: detailed.sameDayAlternatives,
                    hasOtherDays: detailed.alternativeDates.length > 0,
                    hasOtherBarbers: detailed.alternativeBarbers.length > 0,
                  })
                : buildOpenMiniAppInline(),
            }
          );
          return;
        }
      }
    }

    // Delegate free text booking requests to AI agent (Groq <-> Gemini failover)
    if (hasAnyAiProviderConfigured()) {
      await ctx.replyWithChatAction("typing").catch(() => {});
      const aiResult = await handleAiBookingMessage({
        chatId,
        telegramUserId: tgUserId,
        telegramUsername: ctx.from.username,
        firstName: ctx.from.first_name,
        text,
      });
      await ctx.reply(aiResult.text, {
        reply_markup: aiResult.replyMarkup ?? buildMainInlineMenu(),
      });
      return;
    }

    // Fallback: inline menu (keeps reply keyboard reference used only when HTTPS mini app exists)
    await ctx.reply(
      "Выберите действие с помощью кнопок ниже:",
      { reply_markup: isHttpsUrl(getMiniAppUrl()) ? buildMainMenuKeyboard() : buildMainInlineMenu() }
    );
  });
}

export function createTelegramBot(token: string): Bot {
  const bot = new Bot(token);
  registerHandlers(bot);
  return bot;
}

export async function getInitializedBot(): Promise<Bot | null> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) return null;

  if (!botInstance || activeToken !== token) {
    botInstance = createTelegramBot(token);
    activeToken = token;
    botInitPromise = botInstance.init();
  }

  if (botInitPromise) {
    await botInitPromise;
  }

  return botInstance;
}
