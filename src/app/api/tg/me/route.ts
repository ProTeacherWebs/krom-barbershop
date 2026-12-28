import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { handleApiError } from "@/lib/auth";
import { isPaycomConfigured } from "@/lib/payments";
import { requireTelegramUser } from "@/lib/telegram-auth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const tgUser = requireTelegramUser(req);
    const tgUserId = String(tgUser.id);

    const client = await prisma.client.findFirst({
      where: {
        OR: [{ telegramUserId: tgUserId }, { telegramChatId: tgUserId }],
      },
      select: { id: true, name: true, phone: true },
    });

    return NextResponse.json({
      telegramUser: tgUser,
      client,
      paycomEnabled: isPaycomConfigured(),
    });
  } catch (err) {
    return handleApiError(err);
  }
}
