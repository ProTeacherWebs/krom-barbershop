import crypto from "crypto";
import type { NextRequest } from "next/server";
import { AuthError } from "@/lib/auth";

export interface TelegramWebAppUser {
  id: number;
  first_name: string;
  last_name?: string;
  username?: string;
  language_code?: string;
}

export interface ValidatedInitData {
  user: TelegramWebAppUser;
  authDate: number;
  queryId?: string;
}

export function parseStartDeepLinkToken(
  payload: string | undefined | null
): string | null {
  if (!payload) return null;
  const trimmed = payload.trim();
  const match = trimmed.match(/^booking_([A-Za-z0-9_-]{4,32})$/i);
  return match ? match[1].toUpperCase() : null;
}

export function validateTelegramInitData(
  initData: string,
  botToken: string,
  options?: { maxAgeSec?: number; nowMs?: number }
): { ok: true; data: ValidatedInitData } | { ok: false; error: string } {
  if (!initData || !initData.trim()) {
    return { ok: false, error: "Отсутствуют данные авторизации Telegram" };
  }
  if (!botToken || !botToken.trim()) {
    return { ok: false, error: "TELEGRAM_BOT_TOKEN не настроен на сервере" };
  }

  const params = new URLSearchParams(initData);
  const hash = params.get("hash");
  if (!hash || !/^[0-9a-fA-F]{64}$/.test(hash)) {
    return { ok: false, error: "Некорректная подпись initData" };
  }

  params.delete("hash");
  const sortedEntries = Array.from(params.entries()).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const dataCheckString = sortedEntries
    .map(([key, value]) => `${key}=${value}`)
    .join("\n");

  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();
  const expectedHex = crypto
    .createHmac("sha256", secretKey)
    .update(dataCheckString)
    .digest("hex");

  const hashBuf = Buffer.from(hash.toLowerCase(), "hex");
  const expectedBuf = Buffer.from(expectedHex.toLowerCase(), "hex");
  if (
    hashBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(hashBuf, expectedBuf)
  ) {
    return { ok: false, error: "Подпись Telegram initData не прошла проверку" };
  }

  const authDateRaw = params.get("auth_date");
  const authDate = authDateRaw ? Number(authDateRaw) : NaN;
  if (!Number.isInteger(authDate) || authDate <= 0) {
    return { ok: false, error: "Некорректный auth_date в initData" };
  }

  const maxAgeSec = options?.maxAgeSec ?? 86_400; // 24 hours
  const nowSec = Math.floor((options?.nowMs ?? Date.now()) / 1000);
  if (nowSec - authDate > maxAgeSec) {
    return { ok: false, error: "Сессия Telegram устарела. Переоткройте Mini App." };
  }
  if (authDate - nowSec > 300) {
    return { ok: false, error: "Некорректная метка времени initData" };
  }

  const userRaw = params.get("user");
  if (!userRaw) {
    return { ok: false, error: "В initData отсутствует пользователь" };
  }

  let parsedUser: unknown;
  try {
    parsedUser = JSON.parse(userRaw);
  } catch {
    return { ok: false, error: "Не удалось разобрать профиль пользователя Telegram" };
  }

  if (
    !parsedUser ||
    typeof parsedUser !== "object" ||
    typeof (parsedUser as TelegramWebAppUser).id !== "number" ||
    typeof (parsedUser as TelegramWebAppUser).first_name !== "string"
  ) {
    return { ok: false, error: "Некорректные данные пользователя Telegram" };
  }

  const user = parsedUser as TelegramWebAppUser;
  return {
    ok: true,
    data: {
      user: {
        id: user.id,
        first_name: user.first_name,
        last_name: user.last_name,
        username: user.username,
        language_code: user.language_code,
      },
      authDate,
      queryId: params.get("query_id") ?? undefined,
    },
  };
}

export function requireTelegramUser(req: NextRequest): TelegramWebAppUser {
  const initData = req.headers.get("x-telegram-init-data") ?? "";
  const botToken = process.env.TELEGRAM_BOT_TOKEN ?? "";
  const result = validateTelegramInitData(initData, botToken);
  if (!result.ok) {
    throw new AuthError(401, result.error);
  }
  return result.data.user;
}
