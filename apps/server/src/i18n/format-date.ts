import { format, isValid, type Locale } from "date-fns";
import { enUS, es } from "date-fns/locale";
import { DEFAULT_LANGUAGE, isAppLanguage, type AppLanguage } from "./language";

export type DateInput = Date | number | string;

/** date-fns locale for the active admin language. Unknown values use Spanish. */
export const dateFnsLocale = (language: string | null | undefined): Locale => {
  const value = language?.trim().toLowerCase() ?? "";
  if (value === "en" || value.startsWith("en-")) return enUS;
  return es;
};

export const appLanguageOrDefault = (
  language: string | null | undefined,
): AppLanguage => {
  const value = language?.trim().toLowerCase();
  return isAppLanguage(value) ? value : DEFAULT_LANGUAGE;
};

/**
 * Format a date for the admin UI. `language` selects `es` or `en` date-fns
 * locales. Omitted language follows the product default (Spanish).
 * Invalid dates render as an em dash so a bad timestamp cannot crash a screen.
 */
export const formatAppDate = (
  value: DateInput,
  pattern: string,
  language: string | null | undefined = DEFAULT_LANGUAGE,
): string => {
  const date = value instanceof Date ? value : new Date(value);
  if (!isValid(date)) return "—";
  return format(date, pattern, { locale: dateFnsLocale(language) });
};
