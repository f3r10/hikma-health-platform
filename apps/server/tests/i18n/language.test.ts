import { describe, expect, it } from "vitest";
import { formatAppDate } from "@/i18n/format-date";
import { i18n } from "@/i18n/instance";
import {
  LANGUAGE_COOKIE,
  languageCookieString,
  resolveClientLanguage,
  resolveLanguage,
  resolveServerLanguage,
} from "@/i18n/language";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";

describe("admin language resolution", () => {
  it("defaults to Spanish when no cookie is set, ignoring Accept-Language", () => {
    expect(resolveLanguage(undefined)).toBe("es");
    expect(resolveLanguage(null)).toBe("es");
    expect(resolveLanguage("")).toBe("es");
    expect(resolveLanguage("   ")).toBe("es");
    // A browser language tag is not a selected admin language.
    expect(resolveServerLanguage("en-US")).toBe("es");
    expect(resolveServerLanguage(undefined)).toBe("es");
    expect(resolveClientLanguage("")).toBe("es");
    expect(resolveClientLanguage(undefined)).toBe("es");
    expect(
      resolveClientLanguage("other=1; Accept-Language=en-US"),
    ).toBe("es");
  });

  it("selects English or Spanish from the cookie on the server helper", () => {
    expect(resolveServerLanguage("en")).toBe("en");
    expect(resolveServerLanguage("es")).toBe("es");
    expect(resolveServerLanguage(" EN ")).toBe("en");
    expect(resolveServerLanguage("ES")).toBe("es");
    expect(resolveServerLanguage("fr")).toBe("es");
  });

  it("selects English or Spanish from document.cookie on the client helper", () => {
    expect(resolveClientLanguage(`${LANGUAGE_COOKIE}=en`)).toBe("en");
    expect(resolveClientLanguage(`${LANGUAGE_COOKIE}=es`)).toBe("es");
    expect(resolveClientLanguage(`token=abc; ${LANGUAGE_COOKIE}=en`)).toBe(
      "en",
    );
    expect(
      resolveClientLanguage(`${LANGUAGE_COOKIE}=es; session=xyz`),
    ).toBe("es");
    expect(resolveClientLanguage(`${LANGUAGE_COOKIE}=en-US`)).toBe("es");
  });

  it("writes a SameSite=Lax cookie scoped to the whole site", () => {
    expect(languageCookieString("es")).toBe(
      "hh_lang=es; Path=/; SameSite=Lax; Max-Age=31536000",
    );
    expect(languageCookieString("en")).toContain("SameSite=Lax");
    expect(languageCookieString("en")).toContain("Path=/");
    expect(languageCookieString("en")).toContain("hh_lang=en");
  });
});

describe("translation catalogs", () => {
  it("has identical non-empty keys in English and Spanish", () => {
    const english = collectMessages(en);
    const spanish = collectMessages(es);
    const englishKeys = [...english.keys()].sort();
    const spanishKeys = [...spanish.keys()].sort();

    expect(spanishKeys).toEqual(englishKeys);
    expect(englishKeys.length).toBeGreaterThan(0);

    for (const key of englishKeys) {
      const enValue = english.get(key) ?? "";
      const esValue = spanish.get(key) ?? "";
      expect(enValue.trim(), `empty English value for ${key}`).not.toBe("");
      expect(esValue.trim(), `empty Spanish value for ${key}`).not.toBe("");
    }
  });

  it("resolves every key in both languages without returning the raw key", async () => {
    const keys = [...collectMessages(en).keys()];
    for (const language of ["es", "en"] as const) {
      await i18n.changeLanguage(language);
      for (const key of keys) {
        const value = i18n.t(key);
        expect(value, `${language} ${key}`).not.toBe(key);
        expect(String(value).trim(), `${language} ${key}`).not.toBe("");
      }
    }
    await i18n.changeLanguage("en");
  });
});

describe("formatAppDate", () => {
  const date = new Date(2024, 0, 15);

  it("uses the Spanish date-fns locale by default and for es", () => {
    expect(formatAppDate(date, "MMMM", "es")).toBe("enero");
    expect(formatAppDate(date, "MMMM")).toBe("enero");
    expect(formatAppDate(date, "PPP", "es")).toBe("15 de enero de 2024");
  });

  it("uses the English date-fns locale for en", () => {
    expect(formatAppDate(date, "MMMM", "en")).toBe("January");
    expect(formatAppDate(date, "PPP", "en")).toBe("January 15th, 2024");
  });

  it("does not follow a browser-style en-US tag when the app language is Spanish", () => {
    expect(formatAppDate(date, "MMMM", "en-US")).toBe("January");
    expect(formatAppDate(date, "MMMM", "es-EC")).toBe("enero");
  });
});
