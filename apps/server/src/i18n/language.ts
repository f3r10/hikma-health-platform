/** Cookie that selects the admin web language. Read on the server and the client. */
export const LANGUAGE_COOKIE = "hh_lang";

/** One year. The switcher writes this with Path=/ and SameSite=Lax. */
export const LANGUAGE_COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 365;

export const SUPPORTED_LANGUAGES = ["es", "en"] as const;

export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/**
 * Spanish is the product default. A missing or unknown cookie stays on Spanish
 * even when the browser sends `Accept-Language: en-US`.
 */
export const DEFAULT_LANGUAGE: AppLanguage = "es";

export const isAppLanguage = (
  value: string | null | undefined,
): value is AppLanguage => value === "es" || value === "en";

/**
 * Resolve the active language from the `hh_lang` cookie value alone.
 * Tags such as `en-US` are not a language choice; they fall back to Spanish.
 */
export const resolveLanguage = (
  cookieValue: string | null | undefined,
): AppLanguage => {
  if (cookieValue == null) return DEFAULT_LANGUAGE;
  const normalized = cookieValue.trim().toLowerCase();
  return isAppLanguage(normalized) ? normalized : DEFAULT_LANGUAGE;
};

/** Read one cookie from a `Cookie` header or `document.cookie` string. */
export const readCookieValue = (
  cookieHeader: string | null | undefined,
  name: string,
): string | undefined => {
  if (!cookieHeader) return undefined;
  for (const part of cookieHeader.split(";")) {
    const separator = part.indexOf("=");
    if (separator === -1) continue;
    const key = part.slice(0, separator).trim();
    if (key !== name) continue;
    const raw = part.slice(separator + 1).trim();
    try {
      return decodeURIComponent(raw);
    } catch {
      return raw;
    }
  }
  return undefined;
};

/**
 * Server helper. `cookieValue` is the `hh_lang` request cookie (for example
 * from `getCookie`). Accept-Language is not an input and must not be passed
 * here in its place.
 */
export const resolveServerLanguage = (
  cookieValue: string | null | undefined,
): AppLanguage => resolveLanguage(cookieValue);

/** Client helper. `documentCookie` is the full `document.cookie` string. */
export const resolveClientLanguage = (
  documentCookie: string | null | undefined,
): AppLanguage =>
  resolveLanguage(readCookieValue(documentCookie, LANGUAGE_COOKIE));

/** `document.cookie` setter payload: SameSite=Lax, Path=/, one-year Max-Age. */
export const languageCookieString = (language: AppLanguage): string =>
  `${LANGUAGE_COOKIE}=${language}; Path=/; SameSite=Lax; Max-Age=${LANGUAGE_COOKIE_MAX_AGE_SECONDS}`;

export const writeLanguageCookie = (language: AppLanguage): void => {
  if (typeof document === "undefined") return;
  document.cookie = languageCookieString(language);
};
