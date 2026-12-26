import { describe, expect, it } from "vitest";
import {
  assessPediatricGrowth,
  bfaBoys0to60,
  bfaBoys61to228,
  bfaGirls61to228,
  buildWhoGrowthCurve,
  classifyWhoZ,
  hfaGirls61to228,
  interpolateLms,
  lhfaBoys0to60,
  measurementAtZ,
  percentileFromZ,
  wfaBoys0to60,
  wfaBoys61to120,
  wfaGirls0to60,
  wfhGirls,
  wflBoys,
  zScoreFromLms,
} from "../src/whoPediatric";

function row(
  table: readonly (readonly [number, number, number, number])[],
  x: number,
) {
  const found = table.find((entry) => entry[0] === x);
  if (!found) throw new Error(`missing LMS row at ${x}`);
  return { x: found[0], L: found[1], M: found[2], S: found[3] };
}

describe("official WHO LMS tables", () => {
  it("matches published L, M, S at WHO reference ages for boys and girls", () => {
    expect(row(wfaBoys0to60, 0)).toEqual({
      x: 0,
      L: 0.3487,
      M: 3.3464,
      S: 0.14602,
    });
    expect(row(wfaGirls0to60, 0)).toEqual({
      x: 0,
      L: 0.3809,
      M: 3.2322,
      S: 0.14171,
    });
    expect(row(wfaBoys0to60, 24)).toEqual({
      x: 24,
      L: -0.0137,
      M: 12.1515,
      S: 0.11426,
    });
    expect(row(wfaBoys0to60, 60)).toEqual({
      x: 60,
      L: -0.1506,
      M: 18.3366,
      S: 0.13517,
    });
    expect(row(lhfaBoys0to60, 0)).toEqual({
      x: 0,
      L: 1,
      M: 49.8842,
      S: 0.03795,
    });
    expect(row(lhfaBoys0to60, 24)).toEqual({
      x: 24,
      L: 1,
      M: 87.1161,
      S: 0.03507,
    });
    expect(row(bfaBoys0to60, 24)).toEqual({
      x: 24,
      L: -0.6187,
      M: 16.0189,
      S: 0.07785,
    });
    expect(row(wflBoys, 45)).toEqual({
      x: 45,
      L: -0.3521,
      M: 2.441,
      S: 0.09182,
    });
    expect(row(wfhGirls, 65)).toEqual({
      x: 65,
      L: -0.3833,
      M: 7.2402,
      S: 0.09113,
    });
    expect(row(wfaBoys61to120, 61)).toEqual({
      x: 61,
      L: -0.2026,
      M: 18.5057,
      S: 0.12988,
    });
    expect(row(wfaBoys61to120, 120)).toEqual({
      x: 120,
      L: -0.6764,
      M: 31.1586,
      S: 0.16305,
    });
    expect(row(hfaGirls61to228, 120)).toEqual({
      x: 120,
      L: 1,
      M: 138.6363,
      S: 0.04614,
    });
    expect(row(bfaGirls61to228, 120)).toEqual({
      x: 120,
      L: -1.4864,
      M: 16.6133,
      S: 0.12307,
    });
    expect(row(bfaBoys61to228, 215)).toEqual({
      x: 215,
      L: -1.0407,
      M: 21.6638,
      S: 0.12826,
    });
  });
});

describe("WHO LMS math", () => {
  it("returns z = 0 and the 50th percentile at the median", () => {
    const lms = row(wfaBoys0to60, 24);
    expect(zScoreFromLms(lms.M, lms, true)).toBeCloseTo(0, 10);
    expect(percentileFromZ(0)).toBeCloseTo(50, 5);
  });

  it("recovers z = 2 from the +2 SD measurement", () => {
    const lms = row(wfaBoys0to60, 24);
    const sd2 = measurementAtZ(lms, 2);
    expect(sd2).not.toBeNull();
    expect(zScoreFromLms(sd2!, lms, true)).toBeCloseTo(2, 8);
  });

  it("interpolates L, M, S between tabulated months", () => {
    const mid = interpolateLms(wfaBoys0to60, 24.5);
    const a = row(wfaBoys0to60, 24);
    const b = row(wfaBoys0to60, 25);
    expect(mid).not.toBeNull();
    expect(mid!.L).toBeCloseTo((a.L + b.L) / 2, 10);
    expect(mid!.M).toBeCloseTo((a.M + b.M) / 2, 10);
    expect(mid!.S).toBeCloseTo((a.S + b.S) / 2, 10);
  });

  it("applies the WHO restricted-LMS adjustment beyond ±3 SD", () => {
    const lms = row(wfaBoys0to60, 24);
    const sd3 = measurementAtZ(lms, 3)!;
    const sd2 = measurementAtZ(lms, 2)!;
    const heavy = sd3 + (sd3 - sd2);
    const raw = zScoreFromLms(heavy, lms, false)!;
    const adjusted = zScoreFromLms(heavy, lms, true)!;
    expect(raw).toBeGreaterThan(3);
    expect(adjusted).toBeCloseTo(4, 6);

    const sd3neg = measurementAtZ(lms, -3)!;
    const sd2neg = measurementAtZ(lms, -2)!;
    const light = sd3neg - (sd2neg - sd3neg);
    const rawLow = zScoreFromLms(light, lms, false)!;
    const adjustedLow = zScoreFromLms(light, lms, true)!;
    expect(rawLow).toBeLessThan(-3);
    expect(adjustedLow).toBeCloseTo(-4, 6);
  });

  it("does not restrict height-for-age z-scores", () => {
    const lms = row(lhfaBoys0to60, 24);
    const tall = measurementAtZ(lms, 4)!;
    expect(zScoreFromLms(tall, lms, false)).toBeCloseTo(4, 6);
  });
});

describe("assessPediatricGrowth", () => {
  const asOf = new Date(2026, 0, 15);

  it("scores a 2-year-old boy on the 0–5 WHO standards", () => {
    const result = assessPediatricGrowth({
      sex: "male",
      dateOfBirth: "2024-01-15",
      heightCm: 87.1,
      weightKg: 12.2,
      asOf,
    });
    expect(result).not.toBeNull();
    expect(result!.ageYears).toBe(2);
    expect(result!.indicators.map((entry) => entry.indicator)).toEqual([
      "wfa",
      "lhfa",
      "wfh",
      "bfa",
    ]);
    const wfa = result!.indicators.find((entry) => entry.indicator === "wfa");
    expect(wfa?.z).toBeCloseTo(0, 1);
    expect(wfa?.classification.category).toBe("normal");
  });

  it("scores girls at the same WHO reference ages as boys", () => {
    const girl0 = assessPediatricGrowth({
      sex: "female",
      ageMonths: 0,
      ageYears: 0,
      heightCm: 49.1,
      weightKg: 3.2,
      asOf,
    });
    const girl61 = assessPediatricGrowth({
      sex: "female",
      ageMonths: 61,
      ageYears: 5,
      heightCm: 109.6,
      weightKg: 18.3,
      asOf,
    });
    expect(girl0?.indicators.map((entry) => entry.indicator)).toEqual([
      "wfa",
      "lhfa",
      "wfl",
      "bfa",
    ]);
    expect(girl61?.indicators.map((entry) => entry.indicator)).toEqual([
      "wfa",
      "hfa",
      "bfa",
    ]);
  });

  it("scores a 10-year-old girl on the WHO 2007 reference", () => {
    const result = assessPediatricGrowth({
      sex: "female",
      dateOfBirth: "2016-01-15",
      heightCm: 138.6,
      weightKg: 32,
      asOf,
    });
    expect(result).not.toBeNull();
    expect(result!.indicators.map((entry) => entry.indicator)).toEqual([
      "wfa",
      "hfa",
      "bfa",
    ]);
    const hfa = result!.indicators.find((entry) => entry.indicator === "hfa");
    expect(hfa?.z).toBeCloseTo(0, 1);
  });

  it.each([
    [0, 50, 3.3, ["wfa", "lhfa", "wfl", "bfa"]],
    [24, 87, 12.2, ["wfa", "lhfa", "wfh", "bfa"]],
    [60, 110, 18.3, ["wfa", "lhfa", "wfh", "bfa"]],
    [61, 110.3, 18.5, ["wfa", "hfa", "bfa"]],
    [120, 138.6, 31.2, ["wfa", "hfa", "bfa"]],
    [215, 176, 65, ["hfa", "bfa"]],
  ] as const)(
    "covers edge age %s months",
    (ageMonths, heightCm, weightKg, indicators) => {
      const result = assessPediatricGrowth({
        sex: "male",
        ageMonths,
        ageYears: Math.floor(ageMonths / 12),
        heightCm,
        weightKg,
        asOf,
      });
      expect(result).not.toBeNull();
      expect(result!.indicators.map((entry) => entry.indicator)).toEqual([
        ...indicators,
      ]);
    },
  );

  it("returns null at age 18 so adult BMI stays in charge", () => {
    expect(
      assessPediatricGrowth({
        sex: "male",
        dateOfBirth: "2008-01-15",
        heightCm: 170,
        weightKg: 60,
        asOf,
      }),
    ).toBeNull();
  });

  it("returns null when sex, date of birth, or measurements are missing", () => {
    expect(
      assessPediatricGrowth({
        dateOfBirth: "2024-01-15",
        heightCm: 87,
        weightKg: 12,
        asOf,
      }),
    ).toBeNull();
    expect(
      assessPediatricGrowth({
        sex: "male",
        heightCm: 87,
        weightKg: 12,
        asOf,
      }),
    ).toBeNull();
    expect(
      assessPediatricGrowth({
        sex: "other",
        dateOfBirth: "2024-01-15",
        heightCm: 87,
        weightKg: 12,
        asOf,
      }),
    ).toBeNull();
    expect(
      assessPediatricGrowth({
        sex: "female",
        dateOfBirth: "2024-01-15",
        asOf,
      }),
    ).toBeNull();
  });

  it("classifies WHO cut-offs for wasting, overweight, and thinness", () => {
    expect(classifyWhoZ("wfh", -3.1, "cgs").category).toBe("severe_wasting");
    expect(classifyWhoZ("wfh", -2.1, "cgs").category).toBe("wasting");
    expect(classifyWhoZ("bfa", 1.2, "cgs").category).toBe("risk_of_overweight");
    expect(classifyWhoZ("bfa", 2.2, "cgs").category).toBe("overweight");
    expect(classifyWhoZ("bfa", 3.1, "cgs").category).toBe("obesity");
    expect(classifyWhoZ("bfa", 1.2, "who2007").category).toBe("overweight");
    expect(classifyWhoZ("bfa", 2.2, "who2007").category).toBe("obesity");
    expect(classifyWhoZ("hfa", -2.5, "who2007").category).toBe("stunting");
  });

  it("pairs every displayed category with WCAG AA colors", () => {
    const categories = [
      classifyWhoZ("wfa", -3.5, "cgs"),
      classifyWhoZ("wfa", 0, "cgs"),
      classifyWhoZ("bfa", 3.5, "cgs"),
      classifyWhoZ("hfa", -2.2, "who2007"),
      classifyWhoZ("bfa", 1.5, "who2007"),
    ];
    for (const entry of categories) {
      expect(contrast(entry.color, entry.backgroundColor)).toBeGreaterThanOrEqual(
        4.5,
      );
      expect(contrast(entry.color, "#FFFFFF")).toBeGreaterThanOrEqual(4.5);
    }
  });

  it("builds offline SVG curve points from the same LMS tables", () => {
    const curve = buildWhoGrowthCurve({
      indicator: "wfa",
      sex: "male",
      ageMonths: 24,
    });
    expect(curve).not.toBeNull();
    expect(curve!.points.length).toBe(61);
    const month24 = curve!.points.find((point) => point.x === 24);
    expect(month24?.median).toBeCloseTo(12.1515, 4);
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
