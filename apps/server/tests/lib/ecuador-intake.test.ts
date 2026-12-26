import { describe, expect, it } from "vitest";
import { generateCedula, serializePlace } from "@hikmahealth/ecuador";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";
import {
  ageFromDateOfBirth,
  mapIntakeSex,
  validateEcuadorIntake,
} from "@/lib/ecuador-intake";

const quito = serializePlace({
  province: "17",
  canton: "1701",
  parish: "170150",
});

const valid = {
  givenName: "Ana",
  surname: "Prueba",
  identityNumber: generateCedula(),
  dateOfBirth: "2000-06-15",
  sex: "female",
  birthPlace: quito,
  residencePlace: quito,
  ethnicity: "mestizo",
  phone: "0990000001",
  contactPhone: "0990000002",
};

describe("live age from Fecha de nacimiento", () => {
  const today = new Date(2026, 11, 22);

  it("counts completed years and updates on the birthday", () => {
    expect(ageFromDateOfBirth("2000-06-15", today)).toBe(26);
    expect(ageFromDateOfBirth("2000-12-22", today)).toBe(26);
    expect(ageFromDateOfBirth("2000-12-23", today)).toBe(25);
  });

  it("returns null for a missing, invalid, or future date", () => {
    expect(ageFromDateOfBirth("", today)).toBeNull();
    expect(ageFromDateOfBirth("2000-02-31", today)).toBeNull();
    expect(ageFromDateOfBirth("2027-01-01", today)).toBeNull();
  });
});

describe("Ecuador nurse intake validation", () => {
  const today = new Date(2026, 11, 22);

  it("accepts a complete synthetic intake", () => {
    expect(validateEcuadorIntake(valid, today)).toEqual({});
  });

  it("rejects an invalid cédula and accepts a passport fallback", () => {
    expect(
      validateEcuadorIntake({ ...valid, identityNumber: "1750000001" }, today)
        .identityNumber,
    ).toBe("check_digit");
    expect(
      validateEcuadorIntake({ ...valid, identityNumber: "P1234567" }, today),
    ).toEqual({});
  });

  it("maps Sexo to male and female only", () => {
    expect(mapIntakeSex("male")).toBe("male");
    expect(mapIntakeSex("female")).toBe("female");
    expect(mapIntakeSex("other")).toBeNull();
    expect(
      validateEcuadorIntake({ ...valid, sex: "other" }, today).sex,
    ).toBe("sex");
  });
});

describe("Ecuador intake i18n", () => {
  it("keeps English and Spanish intake keys in parity with Fernando's labels", () => {
    const english = [...collectMessages(en).keys()].filter((key) =>
      key.startsWith("patients.ecuador."),
    );
    const spanish = [...collectMessages(es).keys()].filter((key) =>
      key.startsWith("patients.ecuador."),
    );
    expect(spanish.sort()).toEqual(english.sort());
    expect(es.patients.ecuador.intake.givenNames).toBe("Nombres");
    expect(es.patients.ecuador.intake.surnames).toBe("Apellidos");
    expect(es.patients.ecuador.intake.identityNumber).toBe(
      "Número de Cédula de identidad",
    );
    expect(es.patients.ecuador.intake.dateOfBirth).toBe("Fecha de nacimiento");
    expect(es.patients.ecuador.intake.age).toBe("Edad");
    expect(es.patients.ecuador.intake.sexMale).toBe("Masculino");
    expect(es.patients.ecuador.intake.sexFemale).toBe("Femenino");
    expect(es.patients.ecuador.placeOfBirth).toBe("Lugar de nacimiento");
    expect(es.patients.ecuador.placeOfResidence).toBe("Lugar de residencia");
    expect(es.patients.ecuador.intake.ethnicity).toBe("Etnia");
    expect(es.patients.ecuador.intake.phone).toBe("Teléfono");
    expect(es.patients.ecuador.contactPhone).toBe("Teléfono de contacto");
    expect(es.station.triage.registerNewPatient).toBe("Registrar paciente nuevo");
    expect(en.station.triage.registerNewPatient).toBe("Register new patient");
    expect(es.patients.ecuador.intake.description).toContain("brigada");
    expect(en.patients.ecuador.intake.description).toContain("brigade");
    expect(es.patients.ecuador.intake.description.toLowerCase()).not.toContain(
      "clínica",
    );
    expect(en.patients.ecuador.intake.description.toLowerCase()).not.toContain(
      "clinic",
    );
  });
});
