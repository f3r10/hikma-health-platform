import { createInstance, type i18n as I18n } from "i18next";
import { initReactI18next, setI18n } from "react-i18next";
import { DEFAULT_LANGUAGE, type AppLanguage } from "./language";
import { resources } from "./resources";

const shared = {
  resources,
  fallbackLng: DEFAULT_LANGUAGE,
  supportedLngs: ["es", "en"] as AppLanguage[],
  interpolation: { escapeValue: false },
  returnNull: false,
  initImmediate: false,
  react: { useSuspense: false },
} as const;

/** Shared instance used outside a request (unit tests, non-React helpers). */
export const i18n = createInstance();

const defaultLanguage: AppLanguage =
  process.env.VITEST === "true" ? "en" : DEFAULT_LANGUAGE;

void i18n.use(initReactI18next).init({
  ...shared,
  lng: defaultLanguage,
});

/**
 * Isolated instance for one render. A clone shares the process-wide emitter,
 * so one request's language change would rerender another. initReactI18next
 * also replaces the default instance `useTranslation()` uses without a
 * provider (unit tests); put that default back before returning.
 */
export const createRequestI18n = (language: AppLanguage): I18n => {
  const instance = createInstance();
  void instance.use(initReactI18next).init({
    ...shared,
    lng: language,
  });
  setI18n(i18n);
  return instance;
};
