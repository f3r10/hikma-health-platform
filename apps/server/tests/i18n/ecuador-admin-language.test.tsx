import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { EcuadorIdentityCard } from "@/components/patient/EcuadorIdentityCard";
import { LanguageProvider } from "@/i18n/language-context";
import {
  ecuadorIdentityMessage,
  withEcuadorAdminCopy,
} from "@/i18n/ecuador-admin";
import { i18n } from "@/i18n/instance";
import type { RegistrationFieldView } from "@/components/form-builder/PatientRegistrationFields";
import type Patient from "@/models/patient";
import type PatientRegistrationForm from "@/models/patient-registration-form";
import {
  DOCUMENT_TYPE_COLUMN,
  DOCUMENT_TYPE_FIELD_ID,
} from "@hikmahealth/ecuador";

const patient = {
  id: "patient-1",
  government_id: "",
  additional_attributes: {},
} as Patient.EncodedT;

const fields = [
  {
    id: DOCUMENT_TYPE_FIELD_ID,
    column: DOCUMENT_TYPE_COLUMN,
    visible: true,
    deleted: false,
  },
] as PatientRegistrationForm.Field[];

function renderCard(language: "es" | "en") {
  return render(
    <LanguageProvider initialLanguage={language}>
      <EcuadorIdentityCard
        patient={patient}
        fields={fields}
        onSaved={() => undefined}
      />
    </LanguageProvider>,
  );
}

describe("Ecuador admin copy", () => {
  it("renders the identity card in Spanish by default language", () => {
    renderCard("es");
    expect(screen.getByText("Identificación y lugar")).toBeTruthy();
    expect(screen.getAllByText("Tipo de documento").length).toBeGreaterThan(0);
    expect(
      screen.getAllByText("Número de Cédula de identidad").length,
    ).toBeGreaterThan(0);
    expect(screen.getAllByText("Teléfono de contacto").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Lugar de nacimiento").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Lugar de residencia").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Nombres").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Apellidos").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Etnia").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Provincia").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Cantón").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Parroquia").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy();
  });

  it("renders the identity card in English when the admin UI is English", () => {
    renderCard("en");
    expect(screen.getByText("Identification and place")).toBeTruthy();
    expect(screen.getAllByText("Document type").length).toBeGreaterThan(0);
    expect(screen.getAllByText("National ID number").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Contact phone").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Place of birth").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Place of residence").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Given names").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Surnames").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ethnicity").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Province").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Canton").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Parish").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Save" })).toBeTruthy();
  });

  it("translates cédula errors and registration labels with the active language", async () => {
    await i18n.changeLanguage("es");
    expect(ecuadorIdentityMessage(i18n.t.bind(i18n), "cedula", "123")).toBe(
      "La cédula debe tener 10 dígitos.",
    );
    await i18n.changeLanguage("en");
    expect(ecuadorIdentityMessage(i18n.t.bind(i18n), "cedula", "123")).toBe(
      "A cédula must be 10 digits.",
    );

    const view = {
      id: DOCUMENT_TYPE_FIELD_ID,
      column: DOCUMENT_TYPE_COLUMN,
      fieldType: "select",
      label: "Tipo de documento",
      required: true,
      options: [
        { value: "cedula", label: "Cédula" },
        { value: "pasaporte", label: "Pasaporte" },
      ],
      computedDisplay: null,
      value: "",
      errorMessage: null,
      validatorErrors: [],
      testIndex: 0,
    } as RegistrationFieldView;

    await i18n.changeLanguage("en");
    const english = withEcuadorAdminCopy(view, i18n.t.bind(i18n), "en", true);
    expect(english.label).toBe("Document type");
    expect(english.options.map((option) => option.label)).toEqual([
      "National ID",
      "Passport",
    ]);
    expect(english.options.map((option) => option.value)).toEqual([
      "cedula",
      "pasaporte",
    ]);
    await i18n.changeLanguage("en");
  });
});
