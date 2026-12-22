import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LoginScreen } from "@/components/auth/login-screen";
import { LanguageProvider, useLanguage } from "@/i18n/language-context";
import type { AppLanguage } from "@/i18n/language";

const tree = (language: AppLanguage) => (
  <LanguageProvider initialLanguage={language}>
    <LoginScreen onSuccess={() => {}} />
  </LanguageProvider>
);

function DocumentLanguage() {
  const { language } = useLanguage();
  return <html lang={language} />;
}

describe("login SSR language", () => {
  it("renders Spanish by default and English when the language is en", () => {
    const spanish = renderToString(tree("es"));
    expect(spanish).toContain("Iniciar sesión");
    expect(spanish).toContain("Correo electrónico");
    expect(spanish).not.toContain("Sign in");

    const english = renderToString(tree("en"));
    expect(english).toContain("Sign in");
    expect(english).toContain("Email");
    expect(english).not.toContain("Iniciar sesión");

    const spanishDocument = renderToString(
      <LanguageProvider initialLanguage="es">
        <DocumentLanguage />
      </LanguageProvider>,
    );
    const englishDocument = renderToString(
      <LanguageProvider initialLanguage="en">
        <DocumentLanguage />
      </LanguageProvider>,
    );
    expect(spanishDocument).toContain('lang="es"');
    expect(englishDocument).toContain('lang="en"');
  });
});
