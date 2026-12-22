import { Link } from "@tanstack/react-router";
import { useAppTranslation } from "@/i18n/use-app-translation";

export default function Header() {
  const { t } = useAppTranslation();
  return (
    <header className="p-2 flex gap-2 bg-white text-black justify-between">
      <nav className="flex flex-row">
        <div className="px-2 font-bold">
          <Link to="/">{t("nav.home")}</Link>
        </div>
      </nav>
    </header>
  );
}
