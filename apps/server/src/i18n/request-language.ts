import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import {
  LANGUAGE_COOKIE,
  resolveServerLanguage,
  type AppLanguage,
} from "./language";

/** Language for this HTTP request, from the `hh_lang` cookie. Defaults to Spanish. */
export const getRequestLanguage = createServerFn({ method: "GET" }).handler(
  async (): Promise<AppLanguage> =>
    resolveServerLanguage(getCookie(LANGUAGE_COOKIE)),
);
