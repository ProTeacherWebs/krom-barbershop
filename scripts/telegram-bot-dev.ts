import "dotenv/config";
import {
  createTelegramBot,
  syncTelegramBotMetadata,
} from "../src/lib/telegram-bot";

async function main() {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  if (!token) {
    console.error("TELEGRAM_BOT_TOKEN is missing in .env");
    process.exit(1);
  }

  const bot = createTelegramBot(token);
  await syncTelegramBotMetadata(bot);
  console.log("Bot commands, descriptions, and menu button synced with Telegram.");

  // Clear webhook so long-polling can receive updates locally
  await bot.api.deleteWebhook({ drop_pending_updates: false });

  const stop = async () => {
    console.log("Stopping Telegram bot...");
    await bot.stop();
    process.exit(0);
  };
  process.once("SIGINT", stop);
  process.once("SIGTERM", stop);

  await bot.start({
    onStart: (info) => {
      console.log(`Telegram bot @${info.username} is running in long-polling mode.`);
    },
  });
}

main().catch((err) => {
  console.error("Telegram bot dev error:", err);
  process.exit(1);
});
