import { useTranslation } from "react-i18next";
import { useLanguage } from "./language-context";
import type { AppLanguage } from "./language";

const OPTIONS: AppLanguage[] = ["es", "en"];

/** Segmented Español / English control. Writes the `hh_lang` cookie. */
export function LanguageSwitcher({ className }: { className?: string }) {
  const { t } = useTranslation();
  const { language, setLanguage } = useLanguage();

  return (
    <div
      role="group"
      aria-label={t("common.language.label")}
      className={`inline-flex items-center rounded-md border bg-background p-0.5 text-sm ${className ?? ""}`}
    >
      {OPTIONS.map((option) => {
        const active = language === option;
        return (
          <button
            key={option}
            type="button"
            aria-pressed={active}
            onClick={() => setLanguage(option)}
            className={`rounded px-2.5 py-1 transition-colors ${
              active
                ? "bg-primary text-primary-foreground"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            {t(`common.language.${option}`)}
          </button>
        );
      })}
    </div>
  );
}
