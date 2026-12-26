import { describe, expect, it } from "vitest";
import { displayBmi } from "@/lib/adult-bmi-display";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";

describe("displayBmi", () => {
  it("uses a stored BMI when one is present", () => {
    expect(displayBmi("22.86", 175, 70)).toBe(22.9);
  });

  it("computes BMI from height and weight while the nurse types", () => {
    expect(displayBmi(null, 170, 70)).toBe(24.2);
    expect(displayBmi(null, "170", "85")).toBe(29.4);
  });

  it("returns null when height or weight is missing or invalid", () => {
    expect(displayBmi(null, null, 70)).toBeNull();
    expect(displayBmi(null, 170, null)).toBeNull();
    expect(displayBmi(null, "", 70)).toBeNull();
    expect(displayBmi(null, 0, 70)).toBeNull();
    expect(displayBmi(null, 170, -1)).toBeNull();
  });
});

describe("adult BMI category copy", () => {
  it("keeps the clinical Spanish labels and matching English keys", () => {
    const english = collectMessages(en);
    const spanish = collectMessages(es);
    expect(spanish.get("patientsUi.bmiCategory.bajo_peso")).toBe("Bajo peso");
    expect(spanish.get("patientsUi.bmiCategory.normal")).toBe("Normal");
    expect(spanish.get("patientsUi.bmiCategory.sobrepeso")).toBe("Sobrepeso");
    expect(spanish.get("patientsUi.bmiCategory.obesidad_i")).toBe("Obesidad I");
    expect(spanish.get("patientsUi.bmiCategory.obesidad_ii")).toBe("Obesidad II");
    expect(spanish.get("patientsUi.bmiCategory.obesidad_iii")).toBe(
      "Obesidad III",
    );
    for (const key of [
      "patientsUi.bmiCategory.bajo_peso",
      "patientsUi.bmiCategory.normal",
      "patientsUi.bmiCategory.sobrepeso",
      "patientsUi.bmiCategory.obesidad_i",
      "patientsUi.bmiCategory.obesidad_ii",
      "patientsUi.bmiCategory.obesidad_iii",
      "patientsUi.bmiNote.adultOnly",
      "patientsUi.bmiNote.needsDob",
      "patients.detail.bmi",
    ]) {
      expect(english.get(key)?.trim()).toBeTruthy();
      expect(spanish.get(key)?.trim()).toBeTruthy();
    }
  });
});
