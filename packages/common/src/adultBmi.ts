/**
 * WHO adult BMI (IMC) category for patients 18 and older.
 *
 * Cut-offs, labelled in Spanish for clinic display:
 * Bajo peso < 18.5, Normal 18.5–24.9, Sobrepeso 25–29.9,
 * Obesidad I 30–34.9, Obesidad II 35–39.9, Obesidad III ≥ 40.
 * The comparison is exact: 24.9 is Normal and 25 is Sobrepeso.
 * Pediatric curves are a separate ticket, so anyone under 18 gets no category.
 *
 * Each color is dark text on a pale tint and clears WCAG AA (4.5:1) against
 * that tint and against white. Callers still render `label`, so the category
 * is never communicated by color alone.
 */

export const ADULT_BMI_MIN_AGE_YEARS = 18;

export type AdultBmiCategoryId =
  | "bajo_peso"
  | "normal"
  | "sobrepeso"
  | "obesidad_i"
  | "obesidad_ii"
  | "obesidad_iii";

export interface AdultBmiClassification {
  /** The BMI that was classified, in kg/m². */
  bmi: number;
  category: AdultBmiCategoryId;
  /** Spanish WHO label. Always shown with the color. */
  label: string;
  /** Text color. Readable on white and on `backgroundColor`. */
  color: string;
  /** Pale tint behind the label. */
  backgroundColor: string;
}

export interface ClassifyAdultBmiInput {
  /**
   * BMI in kg/m². When omitted, it is computed from height and weight.
   * A provided value is what gets classified, so the label matches the
   * number on screen even if it was already rounded for display.
   */
  bmi?: number | string | null;
  /** Centimetres. Blank, zero, or negative counts as missing. */
  heightCm?: number | string | null;
  /** Kilograms. Blank, zero, or negative counts as missing. */
  weightKg?: number | string | null;
  /**
   * Completed years. Used as given when it is a finite number, including 0.
   * Otherwise age is taken from `dateOfBirth`.
   */
  ageYears?: number | null;
  /** Civil date, "YYYY-MM-DD" or a Date. Ignored when `ageYears` is finite. */
  dateOfBirth?: Date | string | null;
  /**
   * When the vital applies. Defaults to now. Compared as a local calendar
   * date against a civil date of birth.
   */
  asOf?: Date | null;
}

type Category = {
  id: AdultBmiCategoryId;
  label: string;
  /** BMI values strictly below this bound belong to the category. */
  maxExclusive: number;
  color: string;
  backgroundColor: string;
};

const CATEGORIES: readonly Category[] = [
  {
    id: "bajo_peso",
    label: "Bajo peso",
    maxExclusive: 18.5,
    color: "#0D47A1",
    backgroundColor: "#E3F2FD",
  },
  {
    id: "normal",
    label: "Normal",
    maxExclusive: 25,
    color: "#1B5E20",
    backgroundColor: "#E8F5E9",
  },
  {
    id: "sobrepeso",
    label: "Sobrepeso",
    maxExclusive: 30,
    color: "#7A4F01",
    backgroundColor: "#FFF8E1",
  },
  {
    id: "obesidad_i",
    label: "Obesidad I",
    maxExclusive: 35,
    color: "#9A3412",
    backgroundColor: "#FFF7ED",
  },
  {
    id: "obesidad_ii",
    label: "Obesidad II",
    maxExclusive: 40,
    color: "#991B1B",
    backgroundColor: "#FEF2F2",
  },
  {
    id: "obesidad_iii",
    label: "Obesidad III",
    maxExclusive: Number.POSITIVE_INFINITY,
    color: "#4A148C",
    backgroundColor: "#F3E5F5",
  },
];

/**
 * Adult WHO category for a vital, or null when it must not be labelled:
 * the patient is under 18, age is unknown, or height or weight is missing.
 */
export function classifyAdultBmi(
  input: ClassifyAdultBmiInput,
): AdultBmiClassification | null {
  const heightCm = positiveNumber(input.heightCm);
  const weightKg = positiveNumber(input.weightKg);
  if (heightCm === null || weightKg === null) return null;

  const ageYears = resolveAgeYears(input);
  if (ageYears === null || ageYears < ADULT_BMI_MIN_AGE_YEARS) return null;

  const provided = positiveNumber(input.bmi);
  const bmi = provided ?? weightKg / (heightCm / 100) ** 2;
  if (!Number.isFinite(bmi) || bmi <= 0) return null;

  const category = CATEGORIES.find((entry) => bmi < entry.maxExclusive);
  if (!category) return null;

  return {
    bmi,
    category: category.id,
    label: category.label,
    color: category.color,
    backgroundColor: category.backgroundColor,
  };
}

function positiveNumber(
  value: number | string | null | undefined,
): number | null {
  if (typeof value === "string") {
    if (value.trim() === "") return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return parsed;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0)
    return null;
  return value;
}

function resolveAgeYears(input: ClassifyAdultBmiInput): number | null {
  if (typeof input.ageYears === "number" && Number.isFinite(input.ageYears)) {
    return input.ageYears;
  }

  const dob = civilDate(input.dateOfBirth);
  if (!dob) return null;

  const asOf = input.asOf == null ? new Date() : input.asOf;
  if (Number.isNaN(asOf.getTime())) return null;
  return completedYears(dob, asOf);
}

/**
 * A date of birth is a calendar date. "YYYY-MM-DD" (or that prefix before a
 * time) is read from its parts so a UTC instant cannot shift the day.
 * A Date is already a local calendar value, matching how the database driver
 * and the date picker build one.
 */
function civilDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  if (value instanceof Date)
    return Number.isNaN(value.getTime()) ? null : value;

  const trimmed = value.trim();
  if (trimmed === "") return null;

  const matched = /^(\d{4})-(\d{2})-(\d{2})(?:$|T)/.exec(trimmed);
  if (matched) {
    const year = Number(matched[1]);
    const month = Number(matched[2]);
    const day = Number(matched[3]);
    const date = new Date(year, month - 1, day);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      return null;
    }
    return date;
  }

  const fallback = new Date(trimmed);
  return Number.isNaN(fallback.getTime()) ? null : fallback;
}

function completedYears(dob: Date, asOf: Date): number {
  let years = asOf.getFullYear() - dob.getFullYear();
  const monthDiff = asOf.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && asOf.getDate() < dob.getDate())) {
    years -= 1;
  }
  return years;
}
