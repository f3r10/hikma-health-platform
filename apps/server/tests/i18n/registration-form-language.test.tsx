import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { buildRegistrationFieldView } from "@/components/form-builder/PatientRegistrationFields";
import { baseFields } from "@/data/registration-form-base-fields";
import { LanguageProvider } from "@/i18n/language-context";
import { Language } from "@/models/language";
import {
  DEFAULT_REGISTRATION_FORM_NAME,
  displayRegistrationFormName,
  registrationContentLanguage,
  useRegistrationContentLanguage,
} from "@/i18n/registration-language";
import { useAppTranslation } from "@/i18n/use-app-translation";

function CustomizerLanguageProbe() {
  const { t } = useAppTranslation();
  const [contentLanguage] = useRegistrationContentLanguage();
  const givenName = baseFields.find((field) => field.column === "given_name");
  const sex = baseFields.find((field) => field.column === "sex");

  return (
    <div>
      <h1>{t("patients.customize.pageTitle")}</h1>
      <p>
        {displayRegistrationFormName(
          DEFAULT_REGISTRATION_FORM_NAME,
          t("patients.customize.defaultFormName"),
        )}
      </p>
      <p data-testid="content-language">{contentLanguage}</p>
      <p data-testid="given-name">
        {Language.getTranslation(givenName!.label, contentLanguage)}
      </p>
      <p data-testid="sex-option">
        {Language.getTranslation(sex!.options[0], contentLanguage)}
      </p>
      <p>{t("patients.customize.fieldTypes.text")}</p>
      <button type="button">{t("patients.customize.addField")}</button>
    </div>
  );
}

describe("registration form content language", () => {
  it("defaults to Spanish unless the admin UI is English", () => {
    expect(registrationContentLanguage("es")).toBe("es");
    expect(registrationContentLanguage("en")).toBe("en");
    expect(registrationContentLanguage("en-US")).toBe("es");
    expect(registrationContentLanguage("")).toBe("es");
  });

  it("translates only the untouched default form name", () => {
    expect(
      displayRegistrationFormName(
        DEFAULT_REGISTRATION_FORM_NAME,
        "Formulario de registro de pacientes",
      ),
    ).toBe("Formulario de registro de pacientes");
    expect(
      displayRegistrationFormName(
        "Clínica Norte",
        "Formulario de registro de pacientes",
      ),
    ).toBe("Clínica Norte");
  });

  it("renders registration fields in the active language and keeps stored option values", () => {
    const sex = baseFields.find((field) => field.column === "sex");
    const dynamic = {
      value: undefined,
      required: true,
      computedDisplay: null,
      errorMessage: null,
      validatorErrors: [],
      clinicOptions: [],
    };
    const spanish = buildRegistrationFieldView(sex!, 0, "es", dynamic);
    const english = buildRegistrationFieldView(sex!, 0, "en", dynamic);

    expect(spanish.label).toBe("Sexo");
    expect(spanish.options[0]).toEqual({ value: "male", label: "Masculino" });
    expect(english.label).toBe("Sex");
    expect(english.options[0]).toEqual({ value: "male", label: "Male" });
  });

  it("keeps an English-only saved label when Spanish is missing", () => {
    const saved = { en: "Blood type" } as Language.TranslationObject;
    expect(Language.getTranslation(saved, "es")).toBe("Blood type");
    expect(Language.getTranslation({ en: "Blood type", es: "Tipo de sangre" }, "es")).toBe(
      "Tipo de sangre",
    );
  });

  it("renders the customizer chrome and default fields in Spanish", () => {
    render(
      <LanguageProvider initialLanguage="es">
        <CustomizerLanguageProbe />
      </LanguageProvider>,
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Personalizar formulario de registro",
    );
    expect(
      screen.getByText("Formulario de registro de pacientes"),
    ).toBeTruthy();
    expect(screen.getByTestId("content-language").textContent).toBe("es");
    expect(screen.getByTestId("given-name").textContent).toBe("Nombre");
    expect(screen.getByTestId("sex-option").textContent).toBe("masculino");
    expect(screen.getByText("texto")).toBeTruthy();
    expect(screen.getByRole("button", { name: "+ Agregar campo" })).toBeTruthy();
  });

  it("renders the same fields in English when the admin UI is English", () => {
    render(
      <LanguageProvider initialLanguage="en">
        <CustomizerLanguageProbe />
      </LanguageProvider>,
    );

    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe(
      "Customize Registration Form",
    );
    expect(screen.getByText(DEFAULT_REGISTRATION_FORM_NAME)).toBeTruthy();
    expect(screen.getByTestId("content-language").textContent).toBe("en");
    expect(screen.getByTestId("given-name").textContent).toBe("First Name");
    expect(screen.getByTestId("sex-option").textContent).toBe("male");
    expect(screen.getByText("Text")).toBeTruthy();
    expect(screen.getByRole("button", { name: "+ Add Field" })).toBeTruthy();
  });
});
