import crypto from "crypto";
import { describe, expect, it } from "vitest";
import {
  parseStartDeepLinkToken,
  validateTelegramInitData,
} from "@/lib/telegram-auth";
import { buildMainInlineMenu } from "@/lib/telegram-bot";

const TEST_BOT_TOKEN = "123456:ABC-DEF1234ghIkl-zyx57W2v1u123ew11";

function signInitData(
  paramsObj: Record<string, string>,
  botToken = TEST_BOT_TOKEN
): string {
  const sorted = Object.entries(paramsObj).sort(([a], [b]) =>
    a.localeCompare(b)
  );
  const checkString = sorted.map(([k, v]) => `${k}=${v}`).join("\n");
  const secretKey = crypto
    .createHmac("sha256", "WebAppData")
    .update(botToken)
    .digest();
  const hash = crypto
    .createHmac("sha256", secretKey)
    .update(checkString)
    .digest("hex");

  const search = new URLSearchParams({ ...paramsObj, hash });
  return search.toString();
}

describe("Telegram initData HMAC-SHA256 validation", () => {
  const fixedNowMs = 1_760_000_000_000;
  const fixedAuthDate = Math.floor(fixedNowMs / 1000) - 60;

  it("accepts validly signed initData and parses user payload", () => {
    const user = {
      id: 987654321,
      first_name: "Тимур",
      last_name: "Алимов",
      username: "timur_a",
    };
    const initData = signInitData({
      auth_date: String(fixedAuthDate),
      query_id: "AAHdF6IQAAAAAN0XohDhrOrc",
      user: JSON.stringify(user),
    });

    const result = validateTelegramInitData(initData, TEST_BOT_TOKEN, {
      nowMs: fixedNowMs,
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.data.user).toEqual(user);
      expect(result.data.authDate).toBe(fixedAuthDate);
      expect(result.data.queryId).toBe("AAHdF6IQAAAAAN0XohDhrOrc");
    }
  });

  it("rejects tampered user payload or wrong bot token", () => {
    const initData = signInitData({
      auth_date: String(fixedAuthDate),
      user: JSON.stringify({ id: 1, first_name: "Alex" }),
    });

    const wrongToken = validateTelegramInitData(initData, "999999:OTHER_TOKEN", {
      nowMs: fixedNowMs,
    });
    expect(wrongToken.ok).toBe(false);

    const tampered = initData.replace("Alex", "Mallory");
    const tamperedRes = validateTelegramInitData(tampered, TEST_BOT_TOKEN, {
      nowMs: fixedNowMs,
    });
    expect(tamperedRes.ok).toBe(false);
  });

  it("rejects expired auth_date older than 24 hours", () => {
    const staleDate = Math.floor(fixedNowMs / 1000) - 86_401;
    const initData = signInitData({
      auth_date: String(staleDate),
      user: JSON.stringify({ id: 42, first_name: "Old" }),
    });

    const result = validateTelegramInitData(initData, TEST_BOT_TOKEN, {
      nowMs: fixedNowMs,
    });
    expect(result.ok).toBe(false);
  });

  it("rejects missing initData, missing hash, or missing token", () => {
    expect(validateTelegramInitData("", TEST_BOT_TOKEN).ok).toBe(false);
    expect(validateTelegramInitData("user=%7B%7D", TEST_BOT_TOKEN).ok).toBe(false);
    expect(validateTelegramInitData("hash=abc", "").ok).toBe(false);
  });
});

describe("parseStartDeepLinkToken", () => {
  it("extracts uppercased booking token from deep link payload", () => {
    expect(parseStartDeepLinkToken("booking_krmab123")).toBe("KRMAB123");
    expect(parseStartDeepLinkToken("  booking_KRMSEED01  ")).toBe("KRMSEED01");
  });

  it("returns null for non-booking or empty payloads", () => {
    expect(parseStartDeepLinkToken("")).toBeNull();
    expect(parseStartDeepLinkToken(undefined)).toBeNull();
    expect(parseStartDeepLinkToken("promo_summer")).toBeNull();
    expect(parseStartDeepLinkToken("booking_a")).toBeNull();
  });
});

describe("buildMainInlineMenu", () => {
  it("builds inline menu without localhost URLs and keeps callback_data <= 64 bytes", () => {
    const kbLocal = buildMainInlineMenu("http://localhost:3000");
    const localBtns = kbLocal.inline_keyboard.flat();
    const localCallbacks = localBtns
      .map((b) => ("callback_data" in b ? b.callback_data : ""))
      .filter(Boolean);

    expect(localCallbacks).toEqual(
      expect.arrayContaining([
        "menu:book",
        "menu:bookings",
        "menu:barbers",
        "menu:services",
        "menu:contacts",
      ])
    );
    for (const btn of localBtns) {
      expect("url" in btn).toBe(false);
      expect("web_app" in btn).toBe(false);
    }
    for (const cb of localCallbacks) {
      expect(Buffer.byteLength(cb, "utf8")).toBeLessThanOrEqual(64);
    }

    const kbHttps = buildMainInlineMenu("https://krombarber.uz");
    const httpsBtns = kbHttps.inline_keyboard.flat();
    expect(httpsBtns.some((b) => "web_app" in b && b.web_app?.url === "https://krombarber.uz/tg")).toBe(
      true
    );
  });
});
