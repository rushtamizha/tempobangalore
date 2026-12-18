import { PageTitle } from "@/components/admin/ui";
import { TelegramAlerts } from "@/components/admin/telegram-panel";
import { requireAdmin } from "@/modules/auth/guard";
import { telegramSetup } from "@/modules/telegram/settings";

export default async function TelegramPage() {
  await requireAdmin("system");
  const setup = await telegramSetup();
  return (
    <div className="max-w-4xl space-y-4 sm:space-y-6">
      <PageTitle title="Telegram alerts" description="A Telegram message for each new enquiry and booking request from the website." />
      <TelegramAlerts setup={setup} />
    </div>
  );
}
