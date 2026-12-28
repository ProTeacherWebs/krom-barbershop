import { NextRequest, NextResponse } from "next/server";
import type { Update } from "grammy/types";
import { getInitializedBot } from "@/lib/telegram-bot";
import { resolveAiProviders } from "@/lib/ai-providers";

export async function GET() {
  return NextResponse.json({
    ok: true,
    service: "krom-telegram-webhook",
    configured: Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim()),
    aiProviders: resolveAiProviders().map((p) => ({
      id: p.id,
      model: p.model,
    })),
  });
}

export async function POST(req: NextRequest) {
  const expectedSecret = process.env.TELEGRAM_WEBHOOK_SECRET?.trim();
  if (expectedSecret) {
    const provided = req.headers.get("x-telegram-bot-api-secret-token") ?? "";
    if (provided !== expectedSecret) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
  }

  const bot = await getInitializedBot();
  if (!bot) {
    return NextResponse.json(
      { error: "TELEGRAM_BOT_TOKEN не настроен" },
      { status: 503 }
    );
  }

  let update: Update;
  try {
    update = (await req.json()) as Update;
  } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }

  try {
    await bot.handleUpdate(update);
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Telegram webhook error:", err);
    return NextResponse.json({ ok: true });
  }
}
