import { getActiveBarbers, getActiveServices } from "@/lib/catalog";
import { TelegramMiniApp } from "@/components/tg/TelegramMiniApp";

export const dynamic = "force-dynamic";

export default async function TelegramMiniAppPage() {
  const [services, barbers] = await Promise.all([
    getActiveServices(),
    getActiveBarbers(),
  ]);

  return <TelegramMiniApp services={services} barbers={barbers} />;
}
