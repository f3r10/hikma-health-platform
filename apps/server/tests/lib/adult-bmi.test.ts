import { classifyAdultBmi } from "@hikmahealth/common";
import { describe, expect, it } from "vitest";

/** An adult with both measurements, so only the BMI value varies. */
const adult = { heightCm: 170, weightKg: 70, ageYears: 30 };

const boundaries: Array<[number, string, string]> = [
  [18.49, "bajo_peso", "Bajo peso"],
  [18.5, "normal", "Normal"],
  [24.9, "normal", "Normal"],
  [25, "sobrepeso", "Sobrepeso"],
  [29.9, "sobrepeso", "Sobrepeso"],
  [30, "obesidad_i", "Obesidad I"],
  [34.9, "obesidad_i", "Obesidad I"],
  [35, "obesidad_ii", "Obesidad II"],
  [39.9, "obesidad_ii", "Obesidad II"],
  [40, "obesidad_iii", "Obesidad III"],
];

describe("classifyAdultBmi", () => {
  it.each(boundaries)("classifies %s as %s (%s)", (bmi, category, label) => {
    expect(classifyAdultBmi({ ...adult, bmi })).toMatchObject({
      bmi,
      category,
      label,
    });
  });

  it("classifies values above 40 as Obesidad III", () => {
    expect(classifyAdultBmi({ ...adult, bmi: 45 })?.label).toBe("Obesidad III");
  });

  it("does not apply adult categories under 18", () => {
    expect(classifyAdultBmi({ ...adult, bmi: 31, ageYears: 17 })).toBeNull();
    expect(classifyAdultBmi({ ...adult, bmi: 22, ageYears: 17.9 })).toBeNull();
  });

  it("classifies a patient who has turned 18", () => {
    expect(classifyAdultBmi({ ...adult, bmi: 22, ageYears: 18 })?.label).toBe(
      "Normal",
    );
  });

  it("uses the calendar day of the 18th birthday", () => {
    const measured = { bmi: 22, heightCm: 160, weightKg: 55 };
    expect(
      classifyAdultBmi({
        ...measured,
        dateOfBirth: "2000-06-15",
        asOf: new Date(2018, 5, 14),
      }),
    ).toBeNull();
    expect(
      classifyAdultBmi({
        ...measured,
        dateOfBirth: "2000-06-15",
        asOf: new Date(2018, 5, 15),
      })?.category,
    ).toBe("normal");
  });

  it("returns null when age is unknown", () => {
    expect(
      classifyAdultBmi({ bmi: 22, heightCm: 170, weightKg: 70 }),
    ).toBeNull();
    expect(
      classifyAdultBmi({
        bmi: 22,
        heightCm: 170,
        weightKg: 70,
        ageYears: null,
        dateOfBirth: null,
      }),
    ).toBeNull();
  });

  it.each([
    ["height", { heightCm: null, weightKg: 70 }],
    ["an omitted height", { weightKg: 70 }],
    ["a blank height", { heightCm: "", weightKg: 70 }],
    ["a zero height", { heightCm: 0, weightKg: 70 }],
    ["weight", { heightCm: 170, weightKg: null }],
    ["an omitted weight", { heightCm: 170 }],
    ["a blank weight", { heightCm: 170, weightKg: "" }],
    ["a zero weight", { heightCm: 170, weightKg: 0 }],
  ] as const)("returns null when %s is missing", (_label, measurements) => {
    expect(
      classifyAdultBmi({ bmi: 22, ageYears: 40, ...measurements }),
    ).toBeNull();
  });

  it("classifies from height and weight when bmi is omitted", () => {
    // 70 / 1.7² ≈ 24.2 → Normal. 50 / 1.7² ≈ 17.3 → Bajo peso.
    expect(
      classifyAdultBmi({ heightCm: 170, weightKg: 70, ageYears: 40 })?.category,
    ).toBe("normal");
    expect(
      classifyAdultBmi({ heightCm: 170, weightKg: 50, ageYears: 40 })?.label,
    ).toBe("Bajo peso");
  });

  it("accepts the one-decimal string the vitals form displays", () => {
    expect(classifyAdultBmi({ ...adult, bmi: "18.49" })?.label).toBe(
      "Bajo peso",
    );
    expect(classifyAdultBmi({ ...adult, bmi: "18.5" })?.label).toBe("Normal");
  });

  it("pairs every category with a readable color and its text label", () => {
    const labels = new Set<string>();
    const colors = new Set<string>();
    for (const [bmi] of boundaries) {
      const result = classifyAdultBmi({ ...adult, bmi });
      if (!result) throw new Error(`expected a category for BMI ${bmi}`);
      expect(result.label.length).toBeGreaterThan(0);
      expect(
        contrast(result.color, result.backgroundColor),
      ).toBeGreaterThanOrEqual(4.5);
      expect(contrast(result.color, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
      labels.add(result.label);
      colors.add(result.color);
    }
    expect(labels.size).toBe(6);
    expect(colors.size).toBe(6);
  });
});

function contrast(foreground: string, background: string): number {
  const lighter = Math.max(luminance(foreground), luminance(background));
  const darker = Math.min(luminance(foreground), luminance(background));
  return (lighter + 0.05) / (darker + 0.05);
}

function luminance(hex: string): number {
  const value = Number.parseInt(hex.slice(1), 16);
  return (
    0.2126 * channel(value >> 16) +
    0.7152 * channel(value >> 8) +
    0.0722 * channel(value)
  );
}

function channel(value: number): number {
  const srgb = (value & 255) / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}
