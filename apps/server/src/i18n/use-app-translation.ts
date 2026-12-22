import { useTranslation } from "react-i18next";
import { formatAppDate, type DateInput } from "./format-date";
import { resolveLanguage } from "./language";

/** `t` plus date formatting that follows the active admin language. */
export function useAppTranslation() {
  const { t, i18n } = useTranslation();
  const formatDate = (value: DateInput, pattern: string) =>
    formatAppDate(value, pattern, i18n.language);
  return {
    t,
    i18n,
    formatDate,
    language: resolveLanguage(i18n.language),
  };
}
