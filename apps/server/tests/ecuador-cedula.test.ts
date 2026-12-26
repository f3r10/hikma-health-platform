import { describe, expect, it } from "vitest";
import {
  dpaSource,
  formatPlace,
  generateCedula,
  identityDocumentError,
  classifyIdentityNumber,
  cascadePlace,
  ECUADOR_ETHNICITY_OPTIONS,
  listCantons,
  listParishes,
  listProvinces,
  mergeEcuadorRegistrationFields,
  ecuadorRegistrationFields,
  parsePlace,
  placeError,
  serializePlace,
  validateCedula,
} from "@hikmahealth/ecuador";

const quito = () =>
  serializePlace({ province: "17", canton: "1701", parish: "170150" });

describe("Ecuadorian cédula módulo 10", () => {
  it("accepts a synthetically generated cédula", () => {
    const cedula = generateCedula();
    expect(cedula).toBe("1750000000");
    expect(validateCedula(cedula)).toEqual({ ok: true });
    expect(validateCedula(generateCedula({ province: "01", thirdDigit: 0, serial: "123456" })).ok).toBe(true);
    expect(validateCedula(generateCedula({ province: "24" })).ok).toBe(true);
    expect(validateCedula(generateCedula({ province: "30" })).ok).toBe(true);
    expect(validateCedula("1750-0000-00")).toEqual({ ok: true });
  });

  it("rejects a bad check digit", () => {
    expect(validateCedula("1750000001")).toEqual({
      ok: false,
      code: "check_digit",
    });
  });

  it("rejects a bad province code", () => {
    expect(validateCedula("9950000000")).toEqual({
      ok: false,
      code: "province",
    });
  });

  it("rejects the wrong length", () => {
    expect(validateCedula("12345")).toEqual({ ok: false, code: "length" });
    expect(validateCedula("17500000001")).toEqual({ ok: false, code: "length" });
  });

  it("rejects a third digit of 6 or more", () => {
    expect(validateCedula("1760000000")).toEqual({
      ok: false,
      code: "third_digit",
    });
  });

  it("does not apply módulo 10 to a passport", () => {
    expect(identityDocumentError("pasaporte", "1750000001")).toBeNull();
    expect(identityDocumentError("passport", "not-a-cedula")).toBeNull();
    expect(identityDocumentError("Pasaporte", "123")).toBeNull();
    expect(identityDocumentError("cedula", "1750000001")).toBe("check_digit");
    expect(identityDocumentError("Cédula", generateCedula())).toBeNull();
    expect(identityDocumentError("", "1750000001")).toBeNull();
    expect(identityDocumentError(undefined, "1750000001")).toBeNull();
  });

  it("treats a 10-digit value as a cédula and any other value as a passport", () => {
    expect(classifyIdentityNumber("1750000000")).toEqual({
      kind: "cedula",
      type: "cedula",
      value: "1750000000",
      error: null,
    });
    expect(classifyIdentityNumber("1750000001")).toMatchObject({
      kind: "cedula",
      type: "cedula",
      error: "check_digit",
    });
    expect(classifyIdentityNumber("AB123456")).toEqual({
      kind: "passport",
      type: "pasaporte",
      value: "AB123456",
      error: null,
    });
    expect(classifyIdentityNumber("")).toMatchObject({
      kind: "empty",
      error: "required",
    });
  });
});

describe("Ecuador DPA catalog", () => {
  it("cites the CONALI 17 July 2026 layer and resolves Quito", () => {
    const source = dpaSource();
    expect(source.versionDate).toBe("2026-07-17");
    expect(source.layer).toBe("Hosted/OT_PARROQUIAL_17072026");
    expect(listProvinces().length).toBeGreaterThanOrEqual(24);
    expect(listCantons("17").some((canton) => canton.code === "1701")).toBe(true);
    expect(listParishes("1701").some((parish) => parish.code === "170150")).toBe(true);
    expect(formatPlace(quito())).toContain("QUITO");
    expect(formatPlace(serializePlace({ province: "01", canton: "0101", parish: "010150" }))).toContain("CUENCA");
  });

  it("rejects a place that is not a complete official triple", () => {
    expect(placeError("")).toBeNull();
    expect(placeError(quito())).toBeNull();
    expect(placeError(serializePlace({ province: "17", canton: "", parish: "" }))).toBeTruthy();
    expect(placeError('{"province":"99","canton":"9901","parish":"990150"}')).toBeTruthy();
  });

  it("cascades provincia → cantón → parroquia and clears lower levels", () => {
    const afterProvince = cascadePlace("", "province", "17");
    expect(parsePlace(afterProvince)).toEqual({
      province: "17",
      canton: "",
      parish: "",
    });
    expect(listCantons("17").every((canton) => canton.code.startsWith("17"))).toBe(
      true,
    );

    const afterCanton = cascadePlace(afterProvince, "canton", "1701");
    expect(parsePlace(afterCanton)).toEqual({
      province: "17",
      canton: "1701",
      parish: "",
    });
    expect(
      listParishes("1701").every((parish) => parish.code.startsWith("1701")),
    ).toBe(true);

    const complete = cascadePlace(afterCanton, "parish", "170150");
    expect(placeError(complete)).toBeNull();

    const switched = cascadePlace(complete, "province", "01");
    expect(parsePlace(switched)).toEqual({
      province: "01",
      canton: "",
      parish: "",
    });
    expect(listCantons("01").some((canton) => canton.code === "1701")).toBe(
      false,
    );
  });
});

describe("Ecuador MSP / INEC ethnicity list", () => {
  it("exposes the eight standard options in order", () => {
    expect(ECUADOR_ETHNICITY_OPTIONS.map((option) => option.es)).toEqual([
      "Indígena",
      "Afroecuatoriano/a",
      "Negro/a",
      "Mulato/a",
      "Montubio/a",
      "Mestizo/a",
      "Blanco/a",
      "Otro",
    ]);
    expect(
      mergeEcuadorRegistrationFields([]).find(
        (field) => field.column === "ethnicity",
      )?.options,
    ).toHaveLength(8);
  });
});

describe("Ecuador registration fields", () => {
  it("merges once and does not resurrect a deleted field", () => {
    const base = [
      {
        id: "gov",
        column: "government_id",
        position: 9,
        label: { en: "Government ID", es: "old", ar: "old" },
      },
    ];
    const once = mergeEcuadorRegistrationFields(base);
    const twice = mergeEcuadorRegistrationFields(once);
    expect(twice.filter((field) => field.column === "document_type")).toHaveLength(1);
    expect(once.find((field) => field.column === "government_id")?.label).toMatchObject({
      en: "Document number",
      es: "Número de documento",
    });

    const custom = mergeEcuadorRegistrationFields([
      {
        id: "gov",
        column: "government_id",
        position: 9,
        label: { en: "National ID", es: "Cédula", ar: "old" },
      },
    ]);
    expect(custom.find((field) => field.column === "government_id")?.label.en).toBe("National ID");

    const removed = ecuadorRegistrationFields().map((field) => ({
      ...field,
      deleted: true,
    }));
    const kept = mergeEcuadorRegistrationFields(removed);
    expect(kept.find((field) => field.column === "document_type")?.deleted).toBe(true);
    expect(kept.filter((field) => field.column === "document_type")).toHaveLength(1);
  });
});
