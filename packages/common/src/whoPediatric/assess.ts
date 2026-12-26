import { ADULT_BMI_MIN_AGE_YEARS } from "../adultBmi";
import { classifyWhoZ, type WhoGrowthClassification } from "./classify";
import {
  ageInMonths,
  civilDate,
  completedYears,
  interpolateLms,
  normalizeWhoSex,
  percentileFromZ,
  positiveNumber,
  zScoreFromLms,
  type WhoSex,
} from "./lms";
import {
  indicatorsForAge,
  isWeightBased,
  tableForAge,
  type WhoIndicatorId,
  type WhoReferenceId,
} from "./tables";

export const PEDIATRIC_GROWTH_MAX_AGE_YEARS = ADULT_BMI_MIN_AGE_YEARS;

export type PediatricIndicatorResult = {
  indicator: WhoIndicatorId;
  reference: WhoReferenceId;
  measurement: number;
  z: number;
  percentile: number;
  classification: WhoGrowthClassification;
};

export type PediatricGrowthAssessment = {
  sex: WhoSex;
  ageMonths: number;
  ageYears: number;
  bmi: number | null;
  indicators: PediatricIndicatorResult[];
};

export type AssessPediatricGrowthInput = {
  sex?: string | null;
  dateOfBirth?: Date | string | null;
  ageYears?: number | null;
  ageMonths?: number | null;
  heightCm?: number | string | null;
  weightKg?: number | string | null;
  bmi?: number | string | null;
  asOf?: Date | string | null;
};

/**
 * WHO pediatric growth assessment for patients under 18.
 * Returns null when age is 18 or older, sex is not male/female, age is
 * unknown, or neither weight nor height is usable.
 */
export function assessPediatricGrowth(
  input: AssessPediatricGrowthInput,
): PediatricGrowthAssessment | null {
  const sex = normalizeWhoSex(input.sex ?? null);
  if (!sex) return null;

  const asOf = resolveAsOf(input.asOf);
  if (!asOf) return null;

  const age = resolveAge(input, asOf);
  if (!age) return null;
  if (age.ageYears >= PEDIATRIC_GROWTH_MAX_AGE_YEARS) return null;
  if (age.ageMonths < 0) return null;

  const heightCm = positiveNumber(input.heightCm);
  const weightKg = positiveNumber(input.weightKg);
  const providedBmi = positiveNumber(input.bmi);
  const bmi =
    providedBmi ??
    (heightCm != null && weightKg != null
      ? weightKg / (heightCm / 100) ** 2
      : null);

  if (heightCm == null && weightKg == null && bmi == null) return null;

  const indicators: PediatricIndicatorResult[] = [];
  for (const indicator of indicatorsForAge(age.ageMonths)) {
    const result = scoreIndicator({
      indicator,
      sex,
      ageMonths: age.ageMonths,
      heightCm,
      weightKg,
      bmi,
    });
    if (result) indicators.push(result);
  }

  if (indicators.length === 0) return null;

  return {
    sex,
    ageMonths: age.ageMonths,
    ageYears: age.ageYears,
    bmi: bmi != null && Number.isFinite(bmi) ? bmi : null,
    indicators,
  };
}

export function scoreIndicator(input: {
  indicator: WhoIndicatorId;
  sex: WhoSex;
  ageMonths: number;
  heightCm: number | null;
  weightKg: number | null;
  bmi: number | null;
}): PediatricIndicatorResult | null {
  const table = tableForAge(input.indicator, input.sex, input.ageMonths);
  if (!table) return null;

  const measurement = measurementFor(input);
  if (measurement == null) return null;

  const rawX =
    table.xUnit === "cm"
      ? input.heightCm
      : lookupAgeMonths(input.ageMonths, table.reference);
  if (rawX == null) return null;
  const first = table.rows[0]?.[0];
  const last = table.rows[table.rows.length - 1]?.[0];
  if (first == null || last == null) return null;
  const x = Math.min(Math.max(rawX, first), last);

  const lms = interpolateLms(table.rows, x);
  if (!lms) return null;

  const z = zScoreFromLms(measurement, lms, isWeightBased(input.indicator));
  if (z == null) return null;

  return {
    indicator: input.indicator,
    reference: table.reference,
    measurement,
    z,
    percentile: percentileFromZ(z),
    classification: classifyWhoZ(input.indicator, z, table.reference),
  };
}

function measurementFor(input: {
  indicator: WhoIndicatorId;
  heightCm: number | null;
  weightKg: number | null;
  bmi: number | null;
}): number | null {
  if (input.indicator === "wfa" || input.indicator === "wfl" || input.indicator === "wfh") {
    return input.weightKg;
  }
  if (input.indicator === "lhfa" || input.indicator === "hfa") {
    return input.heightCm;
  }
  return input.bmi;
}

function lookupAgeMonths(
  ageMonths: number,
  reference: WhoReferenceId,
): number | null {
  if (reference === "cgs") {
    if (ageMonths < 0) return null;
    return Math.min(ageMonths, 60);
  }
  if (ageMonths < 61) return 61;
  return ageMonths;
}

function resolveAsOf(value: Date | string | null | undefined): Date | null {
  if (value == null) return new Date();
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function resolveAge(
  input: AssessPediatricGrowthInput,
  asOf: Date,
): { ageMonths: number; ageYears: number } | null {
  if (typeof input.ageMonths === "number" && Number.isFinite(input.ageMonths)) {
    const ageMonths = input.ageMonths;
    const ageYears =
      typeof input.ageYears === "number" && Number.isFinite(input.ageYears)
        ? input.ageYears
        : Math.floor(ageMonths / 12);
    return { ageMonths, ageYears };
  }

  const dob = civilDate(input.dateOfBirth);
  if (dob) {
    const ageMonths = ageInMonths(dob, asOf);
    if (ageMonths == null) return null;
    return { ageMonths, ageYears: completedYears(dob, asOf) };
  }

  if (typeof input.ageYears === "number" && Number.isFinite(input.ageYears)) {
    return { ageMonths: input.ageYears * 12, ageYears: input.ageYears };
  }

  return null;
}
