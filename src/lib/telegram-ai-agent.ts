import { InlineKeyboard } from "grammy";
import { BookingSource, type Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  BookingConflictError,
  BookingValidationError,
  createBooking,
} from "@/lib/booking-service";
import { getAvailableSlots, getTashkentNowParts } from "@/lib/slots";
import {
  buildAlternativesKeyboard,
  checkBarberAvailabilityDetailed,
  formatBookingSuccessMessage,
  type BookingDraftState,
} from "@/lib/ai-booking-alternatives";
import {
  callChatCompletionWithFailover,
  hasAnyAiProviderConfigured,
  type OpenAiChatMessage,
} from "@/lib/ai-providers";
import {
  isPaycomConfigured,
  sendPaycomInvoiceToChat,
} from "@/lib/payments";
import { buildBookingManageKeyboard } from "@/lib/telegram-notifications";

export interface StoredChatMessage {
  role: "user" | "assistant";
  content: string;
}

const TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "list_services",
      description: "Получить список всех активных услуг KROM Barbershop с ценами в сумах и длительностью.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "list_barbers",
      description: "Получить список всех активных мастеров (барберов), их грейды и ID услуг.",
      parameters: { type: "object", properties: {} },
    },
  },
  {
    type: "function",
    function: {
      name: "check_availability",
      description:
        "Проверить свободные слоты и статус дня мастера (выходной, отпуск, больничный, занято) на конкретную дату и время.",
      parameters: {
        type: "object",
        properties: {
          serviceId: { type: "string", description: "ID услуги из list_services" },
          barberId: { type: "string", description: "ID мастера из list_barbers (опционально)" },
          dateIso: { type: "string", description: "Дата в формате YYYY-MM-DD (Asia/Tashkent)" },
          time: { type: "string", description: "Желаемое время HH:mm (опционально)" },
        },
        required: ["serviceId", "dateIso"],
      },
    },
  },
  {
    type: "function",
    function: {
      name: "create_booking",
      description:
        "Создать запись клиента. Если номер телефона неизвестен, вернётся needsPhone=true и нужно вежливо попросить телефон +998.",
      parameters: {
        type: "object",
        properties: {
          serviceId: { type: "string" },
          barberId: { type: "string" },
          dateIso: { type: "string", description: "YYYY-MM-DD" },
          time: { type: "string", description: "HH:mm" },
          clientName: { type: "string" },
          clientPhone: { type: "string", description: "Телефон в формате +998..." },
          clientComment: { type: "string" },
          paymentMethod: {
            type: "string",
            enum: ["ON_SITE", "PAYCOM"],
            description: "Способ оплаты: на месте или Paycom",
          },
        },
        required: ["serviceId", "dateIso", "time"],
      },
    },
  },
];

function shiftIso(dateIso: string, deltaDays: number): string {
  const [y, m, d] = dateIso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) + deltaDays));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, "0")}-${String(dt.getUTCDate()).padStart(2, "0")}`;
}

export async function loadDialogSession(chatId: string): Promise<{
  messages: StoredChatMessage[];
  draft: BookingDraftState;
}> {
  const row = await prisma.telegramDialogSession.findUnique({
    where: { chatId },
  });
  if (!row) {
    return { messages: [], draft: {} };
  }

  const messages = Array.isArray(row.messagesJson)
    ? (row.messagesJson as unknown as StoredChatMessage[]).filter(
        (m) =>
          m &&
          (m.role === "user" || m.role === "assistant") &&
          typeof m.content === "string"
      )
    : [];

  const draft =
    row.draftJson && typeof row.draftJson === "object" && !Array.isArray(row.draftJson)
      ? (row.draftJson as unknown as BookingDraftState)
      : {};

  return { messages, draft };
}

export async function saveDialogSession(
  chatId: string,
  messages: StoredChatMessage[],
  draft: BookingDraftState | null
): Promise<void> {
  const trimmed = messages.slice(-14);
  await prisma.telegramDialogSession.upsert({
    where: { chatId },
    update: {
      messagesJson: trimmed as unknown as Prisma.InputJsonValue,
      draftJson: draft ? (draft as unknown as Prisma.InputJsonValue) : undefined,
    },
    create: {
      chatId,
      messagesJson: trimmed as unknown as Prisma.InputJsonValue,
      draftJson: draft ? (draft as unknown as Prisma.InputJsonValue) : undefined,
    },
  });
}

export async function clearDialogDraft(chatId: string): Promise<void> {
  await prisma.telegramDialogSession
    .update({
      where: { chatId },
      data: { draftJson: {} },
    })
    .catch(() => {});
}

export async function handleAiBookingMessage(params: {
  chatId: string;
  telegramUserId: string;
  telegramUsername?: string;
  firstName: string;
  text: string;
}): Promise<{ text: string; replyMarkup?: InlineKeyboard }> {
  if (!hasAnyAiProviderConfigured()) {
    return {
      text: "ИИ-помощник пока не подключён. Пожалуйста, воспользуйтесь кнопками меню ниже.",
    };
  }

  const [{ messages: history, draft: loadedDraft }, knownClient] = await Promise.all([
    loadDialogSession(params.chatId),
    prisma.client.findFirst({
      where: {
        OR: [
          { telegramUserId: params.telegramUserId },
          { telegramChatId: params.chatId },
        ],
      },
      select: { name: true, phone: true },
    }),
  ]);

  let draft: BookingDraftState = { ...loadedDraft };
  let pendingKeyboard: InlineKeyboard | undefined;
  let bookingConfirmedText: string | null = null;

  const { dateIso: todayIso } = getTashkentNowParts();
  const tomorrowIso = shiftIso(todayIso, 1);

  const systemPrompt = [
    "Ты — вежливый и лаконичный консьерж-агент записи барбершопа KROM Barbershop в Ташкенте (ул. Тараса Шевченко, 24).",
    "Часы работы: ежедневно 10:00–22:00 (Asia/Tashkent, UTC+5). Валюта: узбекские сумы (сум).",
    `Сегодняшняя дата: ${todayIso}. Завтра: ${tomorrowIso}.`,
    knownClient
      ? `Известный клиент: ${knownClient.name}, телефон: ${knownClient.phone}.`
      : `Клиент ещё не оставил телефон. Имя в Telegram: ${params.firstName}.`,
    `Текущий черновик записи: ${JSON.stringify(draft)}.`,
    "Правила:",
    "1. Всегда вызывай list_services и list_barbers, чтобы получить реальные ID и цены, не выдумывай их.",
    "2. Перед записью проверяй расписание через check_availability.",
    "3. Если слот занят или у мастера выходной/отпуск/больничный — коротко и понятно объясни причину. Под твоим сообщением автоматически появятся inline-кнопки с альтернативами (свободное время, другой день, другой мастер).",
    "4. Если телефон клиента неизвестен, попроси его номер (+998...) перед созданием записи.",
    "5. Отвечай кратко, на русском языке, без лишнего markdown.",
  ].join("\n");

  const openAiMessages: OpenAiChatMessage[] = [
    { role: "system", content: systemPrompt },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: "user", content: params.text },
  ];

  let finalReply = "Не удалось обработать запрос. Попробуйте переформулировать или используйте меню.";

  for (let round = 0; round < 5; round++) {
    let completion;
    try {
      completion = await callChatCompletionWithFailover({
        messages: openAiMessages,
        tools: TOOL_DEFINITIONS,
        temperature: 0.2,
      });
    } catch (err) {
      console.error("All AI providers failed:", err);
      finalReply =
        "Сервисы ИИ-записи временно недоступны. Вы можете записаться через кнопку «Записаться» в меню.";
      break;
    }

    if (completion.failoverUsed) {
      console.info(
        `[AI Router] Failover active — served by ${completion.provider} (${completion.model})`
      );
    }

    const msg = completion.message;

    openAiMessages.push({
      role: "assistant",
      content: msg.content,
      ...(msg.tool_calls ? { tool_calls: msg.tool_calls } : {}),
    });

    if (!msg.tool_calls || msg.tool_calls.length === 0) {
      finalReply = msg.content?.trim() || finalReply;
      break;
    }

    for (const tc of msg.tool_calls) {
      let args: Record<string, unknown> = {};
      try {
        args = JSON.parse(tc.function.arguments || "{}");
      } catch {
        args = {};
      }

      let toolOutput: unknown;
      try {
        switch (tc.function.name) {
          case "list_services": {
            const services = await prisma.service.findMany({
              where: { isActive: true },
              orderBy: { sortOrder: "asc" },
              select: {
                id: true,
                slug: true,
                name: true,
                category: true,
                durationMin: true,
                priceUzs: true,
              },
            });
            toolOutput = { services };
            break;
          }
          case "list_barbers": {
            const barbers = await prisma.barber.findMany({
              where: { isActive: true },
              orderBy: { sortOrder: "asc" },
              include: { services: { select: { serviceId: true } } },
            });
            toolOutput = {
              barbers: barbers.map((b) => ({
                id: b.id,
                slug: b.slug,
                name: b.name,
                grade: b.grade,
                ratingAvg: b.ratingAvg,
                serviceIds: b.services.map((s) => s.serviceId),
              })),
            };
            break;
          }
          case "check_availability": {
            const serviceId = String(args.serviceId || "");
            const barberId = args.barberId ? String(args.barberId) : undefined;
            const dateIso = String(args.dateIso || todayIso);
            const time = args.time ? String(args.time) : undefined;

            if (barberId) {
              const detailed = await checkBarberAvailabilityDetailed({
                barberId,
                serviceId,
                dateIso,
                requestedTime: time,
              });
              if (!detailed) {
                toolOutput = { error: "Мастер или услуга не найдены" };
                break;
              }
              draft = {
                ...draft,
                serviceId: detailed.service.id,
                serviceName: detailed.service.name,
                barberId: detailed.barber.id,
                barberName: detailed.barber.name,
                dateIso,
                time: time ?? draft.time,
              };
              if (!detailed.available) {
                pendingKeyboard = buildAlternativesKeyboard({
                  sameDayAlternatives: detailed.sameDayAlternatives,
                  hasOtherDays: detailed.alternativeDates.length > 0,
                  hasOtherBarbers: detailed.alternativeBarbers.length > 0,
                });
              }
              toolOutput = detailed;
            } else {
              const slotsRes = await getAvailableSlots({ serviceId, dateIso });
              const freeTimes = slotsRes.slots
                .filter((s) => s.available)
                .map((s) => s.time);
              draft = {
                ...draft,
                serviceId,
                serviceName: slotsRes.service?.name,
                barberId: undefined,
                barberName: undefined,
                dateIso,
                time: time ?? draft.time,
              };
              const isFree = time ? freeTimes.includes(time) : freeTimes.length > 0;
              if (!isFree) {
                pendingKeyboard = buildAlternativesKeyboard({
                  sameDayAlternatives: freeTimes.slice(0, 6),
                  hasOtherDays: true,
                  hasOtherBarbers: false,
                });
              }
              toolOutput = {
                available: isFree,
                dateIso,
                requestedTime: time,
                freeTimes: freeTimes.slice(0, 12),
                service: slotsRes.service,
              };
            }
            break;
          }
          case "create_booking": {
            const serviceId = String(args.serviceId || draft.serviceId || "");
            const barberId = args.barberId
              ? String(args.barberId)
              : draft.barberId;
            const dateIso = String(args.dateIso || draft.dateIso || "");
            const time = String(args.time || draft.time || "");
            const clientName =
              (args.clientName ? String(args.clientName) : "") ||
              knownClient?.name ||
              params.firstName;
            const clientPhone =
              (args.clientPhone ? String(args.clientPhone) : "") ||
              draft.clientPhone ||
              knownClient?.phone ||
              "";
            const paymentMethod =
              args.paymentMethod === "PAYCOM" ? "PAYCOM" : "ON_SITE";

            draft = {
              ...draft,
              serviceId,
              barberId,
              dateIso,
              time,
              clientName,
              clientPhone: clientPhone || undefined,
              paymentMethod,
            };

            if (!clientPhone) {
              toolOutput = {
                ok: false,
                needsPhone: true,
                message: "Попросите номер телефона клиента (+998...) для завершения записи.",
              };
              break;
            }

            try {
              const usePaycom = paymentMethod === "PAYCOM" && isPaycomConfigured();
              const created = await createBooking({
                serviceId,
                barberId,
                dateIso,
                time,
                clientName,
                clientPhone,
                clientComment: args.clientComment ? String(args.clientComment) : undefined,
                source: BookingSource.TELEGRAM,
                telegramUserId: params.telegramUserId,
                telegramChatId: params.chatId,
                telegramUsername: params.telegramUsername,
                paymentMethod: usePaycom ? "PAYCOM" : "ON_SITE",
              });
              draft = {};

              if (usePaycom) {
                const sent = await sendPaycomInvoiceToChat({
                  chatId: params.chatId,
                  bookingId: created.booking.id,
                });
                bookingConfirmedText = sent.ok
                  ? `⏳ Слот зарезервирован на 10 минут (бронь ${created.booking.publicToken}). Я отправил счёт Payme ниже — после оплаты запись подтвердится автоматически.`
                  : sent.error;
              } else {
                bookingConfirmedText = formatBookingSuccessMessage(created.booking);
                pendingKeyboard = buildBookingManageKeyboard(created.booking.id, false);
              }
              toolOutput = { ok: true, booking: created.booking, paymentRequired: usePaycom };
            } catch (err) {
              if (err instanceof BookingConflictError && barberId) {
                const detailed = await checkBarberAvailabilityDetailed({
                  barberId,
                  serviceId,
                  dateIso,
                  requestedTime: time,
                });
                if (detailed) {
                  pendingKeyboard = buildAlternativesKeyboard({
                    sameDayAlternatives: detailed.sameDayAlternatives,
                    hasOtherDays: detailed.alternativeDates.length > 0,
                    hasOtherBarbers: detailed.alternativeBarbers.length > 0,
                  });
                }
                toolOutput = {
                  ok: false,
                  conflict: true,
                  message: detailed?.messageRu ?? err.message,
                  alternatives: detailed,
                };
              } else if (err instanceof BookingValidationError) {
                toolOutput = { ok: false, error: err.message };
              } else {
                throw err;
              }
            }
            break;
          }
          default:
            toolOutput = { error: "Неизвестный инструмент" };
        }
      } catch (err) {
        console.error("AI tool error:", tc.function.name, err);
        toolOutput = { error: "Ошибка выполнения запроса к расписанию" };
      }

      openAiMessages.push({
        role: "tool",
        tool_call_id: tc.id,
        content: JSON.stringify(toolOutput),
      });
    }
  }

  const replyText = bookingConfirmedText ?? finalReply;
  await saveDialogSession(
    params.chatId,
    [
      ...history,
      { role: "user", content: params.text },
      { role: "assistant", content: replyText },
    ],
    draft
  );

  return { text: replyText, replyMarkup: pendingKeyboard };
}
