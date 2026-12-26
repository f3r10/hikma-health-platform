import { assessPediatricGrowth, classifyAdultBmi } from "@hikmahealth/common";
import { describe, expect, it } from "vitest";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";

describe("pediatric WHO growth on the server", () => {
  it("keeps adult BMI classification unchanged at 18 and older", () => {
    expect(
      classifyAdultBmi({
        bmi: 22,
        heightCm: 170,
        weightKg: 64,
        ageYears: 18,
      })?.category,
    ).toBe("normal");
    expect(
      assessPediatricGrowth({
        sex: "female",
        ageYears: 18,
        heightCm: 160,
        weightKg: 55,
      }),
    ).toBeNull();
  });

  it("keeps English and Spanish OMS keys in parity", () => {
    const english = collectMessages(en);
    const spanish = collectMessages(es);
    const keys = [...english.keys()].filter((key) =>
      key.startsWith("patientsUi.oms."),
    );
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      expect(spanish.get(key)?.trim(), key).toBeTruthy();
      expect(english.get(key)?.trim(), key).toBeTruthy();
    }
    expect(spanish.get("patientsUi.oms.indicator.wfa")).toBe("Peso/Edad");
    expect(spanish.get("patientsUi.oms.indicator.lhfa")).toBe("Talla/Edad");
    expect(spanish.get("patientsUi.oms.indicator.bfa")).toBe("IMC/Edad");
    expect(spanish.get("patientsUi.oms.legend.median")).toBe("Mediana");
    expect(spanish.get("patientsUi.oms.category.severe_wasting")).toBe(
      "Emaciación severa",
    );
  });
});
