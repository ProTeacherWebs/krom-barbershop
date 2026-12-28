CREATE TABLE "TelegramDialogSession" (
    "id" TEXT NOT NULL,
    "chatId" TEXT NOT NULL,
    "messagesJson" JSONB NOT NULL DEFAULT '[]',
    "draftJson" JSONB,
    "updatedAt" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "TelegramDialogSession_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "TelegramDialogSession_chatId_key" ON "TelegramDialogSession"("chatId");
