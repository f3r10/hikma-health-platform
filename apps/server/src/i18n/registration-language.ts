import { useEffect, useState } from "react";
import { useAppTranslation } from "./use-app-translation";

/**
 * Canonical English name stored for a registration form that has never been
 * renamed. Display maps this string; saving does not rewrite it.
 */
export const DEFAULT_REGISTRATION_FORM_NAME = "Patient Registration Form";

/**
 * Language used to render registration-form labels. Follows the admin UI:
 * Spanish unless the admin has selected English. Arabic stays available in
 * the form's own selector, but it is not an admin UI language.
 */
export function registrationContentLanguage(appLanguage: string): "en" | "es" {
  return appLanguage === "en" ? "en" : "es";
}

/** Show the stored name, translating only the untouched default. */
export function displayRegistrationFormName(
  storedName: string,
  translatedDefault: string,
): string {
  if (storedName.trim() === DEFAULT_REGISTRATION_FORM_NAME) {
    return translatedDefault;
  }
  return storedName;
}

/**
 * Content language for the registration customizer and the registration
 * screen. Starts on the admin language and follows it when that language
 * changes.
 */
export function useRegistrationContentLanguage(): [
  string,
  (language: string) => void,
] {
  const { language } = useAppTranslation();
  const content = registrationContentLanguage(language);
  const [selected, setSelected] = useState<string>(content);

  useEffect(() => {
    setSelected(content);
  }, [content]);

  return [selected, setSelected];
}
