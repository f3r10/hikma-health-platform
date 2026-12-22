import { createFileRoute, notFound } from "@tanstack/react-router";
import { SetupWizard } from "@/components/setup/setup-wizard";
import { LanguageSwitcher } from "@/i18n/language-switcher";
import {
  checkSetupTokenFn,
  completeSetupFn,
  getSetupStatusFn,
} from "@/lib/server-functions/setup";

export const Route = createFileRoute("/setup")({
  beforeLoad: async () => {
    const { complete } = await getSetupStatusFn();
    if (complete) throw notFound();
  },
  component: SetupPage,
});

function SetupPage() {
  return (
    <div className="relative min-h-screen">
      <div className="absolute right-4 top-4 z-10">
        <LanguageSwitcher />
      </div>
      <SetupWizard
        checkToken={(token) => checkSetupTokenFn({ data: { token } })}
        completeSetup={(input) => completeSetupFn({ data: input })}
      />
    </div>
  );
}
