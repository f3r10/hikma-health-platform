import { createFileRoute, Outlet } from "@tanstack/react-router";
import { useAppTranslation } from "@/i18n/use-app-translation";

export const Route = createFileRoute("/education")({
  component: EducationLayout,
});

function EducationLayout() {
  const { t } = useAppTranslation();
  return (
    <div className="min-h-screen bg-gray-50">
      <header className="border-b bg-white">
        <div className="max-w-4xl mx-auto px-4 h-14 flex items-center">
          <a href="/" className="flex items-center gap-2">
            <img
              src="/logo187.png"
              alt={t("education.public.brandAlt")}
              className="h-8 w-8"
            />
            <span className="font-semibold text-lg">{t("common.appName")}</span>
          </a>
        </div>
      </header>
      <Outlet />
    </div>
  );
}
