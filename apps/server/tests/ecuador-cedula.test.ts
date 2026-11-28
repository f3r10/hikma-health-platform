import { describe, expect, it } from "vitest";
import {
  dpaSource,
  formatPlace,
  generateCedula,
  identityDocumentError,
  listCantons,
  listParishes,
  listProvinces,
  mergeEcuadorRegistrationFields,
  ecuadorRegistrationFields,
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
