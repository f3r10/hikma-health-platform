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
    expect(screen.getByText("Tipo de documento")).toBeTruthy();
    expect(screen.getByText("Número de documento")).toBeTruthy();
    expect(screen.getByText("Teléfono de contacto")).toBeTruthy();
    expect(screen.getByText("Lugar de nacimiento")).toBeTruthy();
    expect(screen.getByText("Lugar de residencia")).toBeTruthy();
    expect(screen.getAllByText("Provincia").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Cantón").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Parroquia").length).toBeGreaterThan(0);
    expect(screen.getByRole("button", { name: "Guardar" })).toBeTruthy();
  });

  it("renders the identity card in English when the admin UI is English", () => {
    renderCard("en");
    expect(screen.getByText("Identification and place")).toBeTruthy();
    expect(screen.getByText("Document type")).toBeTruthy();
    expect(screen.getByText("Document number")).toBeTruthy();
    expect(screen.getByText("Contact phone")).toBeTruthy();
    expect(screen.getByText("Place of birth")).toBeTruthy();
    expect(screen.getByText("Place of residence")).toBeTruthy();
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
