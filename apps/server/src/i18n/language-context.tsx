import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { I18nextProvider, useTranslation } from "react-i18next";
import { createRequestI18n, i18n as globalI18n } from "./instance";
import {
  resolveLanguage,
  writeLanguageCookie,
  type AppLanguage,
} from "./language";

type LanguageContextValue = {
  language: AppLanguage;
  setLanguage: (language: AppLanguage) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);

export function LanguageProvider({
  initialLanguage,
  children,
}: {
  initialLanguage: AppLanguage;
  children: ReactNode;
}) {
  const [language, setLanguageState] = useState<AppLanguage>(initialLanguage);
  const instance = useMemo(() => createRequestI18n(language), [language]);

  const setLanguage = useCallback((next: AppLanguage) => {
    const resolved = resolveLanguage(next);
    writeLanguageCookie(resolved);
    void globalI18n.changeLanguage(resolved);
    if (typeof document !== "undefined") {
      document.documentElement.lang = resolved;
    }
    setLanguageState(resolved);
  }, []);

  const value = useMemo(
    () => ({ language, setLanguage }),
    [language, setLanguage],
  );

  return (
    <LanguageContext.Provider value={value}>
      <I18nextProvider i18n={instance}>{children}</I18nextProvider>
    </LanguageContext.Provider>
  );
}

export function useLanguage(): LanguageContextValue {
  const context = useContext(LanguageContext);
  const { i18n } = useTranslation();
  const fallback = useMemo<LanguageContextValue>(
    () => ({
      language: resolveLanguage(i18n.resolvedLanguage ?? i18n.language),
      setLanguage: (next: AppLanguage) => {
        const resolved = resolveLanguage(next);
        writeLanguageCookie(resolved);
        void i18n.changeLanguage(resolved);
        if (typeof document !== "undefined") {
          document.documentElement.lang = resolved;
        }
      },
    }),
    [i18n],
  );
  return context ?? fallback;
}
