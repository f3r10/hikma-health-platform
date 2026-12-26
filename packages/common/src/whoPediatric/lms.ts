/**
 * WHO LMS z-score math used by the Child Growth Standards (0–5 years) and
 * the WHO Reference 2007 (5–19 years). All tables are local; nothing is
 * fetched at runtime.
 */

import type { LmsRow } from "./lmsTables";

export type WhoSex = "male" | "female";

export type Lms = {
  L: number;
  M: number;
  S: number;
};

export const WHO_DAYS_PER_MONTH = 30.4375;

export const WHO_CURVE_Z_SCORES = [-3, -2, -1, 0, 1, 2, 3] as const;

/** Weight-based indicators use the WHO restricted-LMS adjustment beyond ±3 SD. */
export const WEIGHT_BASED_INDICATORS = new Set([
  "wfa",
  "wfl",
  "wfh",
  "bfa",
] as const);

export function interpolateLms(
  table: readonly LmsRow[],
  x: number,
): Lms | null {
  if (!Number.isFinite(x) || table.length === 0) return null;
  const first = table[0];
  const last = table[table.length - 1];
  if (!first || !last) return null;
  if (x < first[0] || x > last[0]) return null;

  let lo = 0;
  let hi = table.length - 1;
  while (lo <= hi) {
    const mid = (lo + hi) >> 1;
    const row = table[mid];
    if (!row) break;
    if (row[0] === x) return { L: row[1], M: row[2], S: row[3] };
    if (row[0] < x) lo = mid + 1;
    else hi = mid - 1;
  }

  const right = table[lo];
  const left = table[lo - 1];
  if (!left || !right) return null;
  const span = right[0] - left[0];
  if (span === 0) return { L: left[1], M: left[2], S: left[3] };
  const t = (x - left[0]) / span;
  return {
    L: left[1] + (right[1] - left[1]) * t,
    M: left[2] + (right[2] - left[2]) * t,
    S: left[3] + (right[3] - left[3]) * t,
  };
}

/** Measurement at a z-score: M (1 + L S z)^(1/L), or M exp(S z) when L = 0. */
export function measurementAtZ(lms: Lms, z: number): number | null {
  const { L, M, S } = lms;
  if (!(M > 0) || !(S > 0) || !Number.isFinite(z)) return null;
  if (L === 0) return M * Math.exp(S * z);
  const inner = 1 + L * S * z;
  if (inner <= 0) return null;
  return M * inner ** (1 / L);
}

/**
 * Box-Cox z-score. When `restrict` is true and |z| > 3, apply the WHO
 * restricted-LMS adjustment used for weight-based indicators.
 */
export function zScoreFromLms(
  measurement: number,
  lms: Lms,
  restrict: boolean,
): number | null {
  if (!(measurement > 0) || !(lms.M > 0) || !(lms.S > 0)) return null;

  const raw =
    lms.L === 0
      ? Math.log(measurement / lms.M) / lms.S
      : ((measurement / lms.M) ** lms.L - 1) / (lms.L * lms.S);

  if (!Number.isFinite(raw)) return null;
  if (!restrict || Math.abs(raw) <= 3) return raw;
  return restrictWhoZ(measurement, lms, raw);
}

function restrictWhoZ(measurement: number, lms: Lms, raw: number): number {
  if (raw > 3) {
    const sd3 = measurementAtZ(lms, 3);
    const sd2 = measurementAtZ(lms, 2);
    if (sd3 == null || sd2 == null) return raw;
    const sd23 = sd3 - sd2;
    if (!(sd23 > 0)) return raw;
    return 3 + (measurement - sd3) / sd23;
  }

  const sd3neg = measurementAtZ(lms, -3);
  const sd2neg = measurementAtZ(lms, -2);
  if (sd3neg == null || sd2neg == null) return raw;
  const sd23neg = sd2neg - sd3neg;
  if (!(sd23neg > 0)) return raw;
  return -3 + (measurement - sd3neg) / sd23neg;
}

/** Standard normal CDF via a high-accuracy erf approximation. */
export function percentileFromZ(z: number): number {
  if (!Number.isFinite(z)) return Number.NaN;
  const p = 0.5 * (1 + erf(z / Math.SQRT2));
  if (p <= 0) return 0;
  if (p >= 1) return 100;
  return p * 100;
}

function erf(x: number): number {
  // Abramowitz and Stegun 7.1.26, refined with a Horner form. Absolute error
  // is well below 1e-7, which is more than enough for a displayed percentile.
  const sign = x < 0 ? -1 : 1;
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) *
      t +
      0.254829592) *
      t *
      Math.exp(-ax * ax);
  return sign * y;
}

export function ageInMonths(
  dateOfBirth: Date,
  asOf: Date,
): number | null {
  if (Number.isNaN(dateOfBirth.getTime()) || Number.isNaN(asOf.getTime())) {
    return null;
  }
  const ms = asOf.getTime() - dateOfBirth.getTime();
  if (ms < 0) return null;
  return ms / (WHO_DAYS_PER_MONTH * 24 * 60 * 60 * 1000);
}

export function completedYears(dob: Date, asOf: Date): number {
  let years = asOf.getFullYear() - dob.getFullYear();
  const monthDiff = asOf.getMonth() - dob.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && asOf.getDate() < dob.getDate())) {
    years -= 1;
  }
  return years;
}

export function civilDate(
  value: Date | string | null | undefined,
): Date | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }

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

export function normalizeWhoSex(
  value: string | null | undefined,
): WhoSex | null {
  if (value == null) return null;
  const normalized = value.trim().toLowerCase();
  if (
    normalized === "male" ||
    normalized === "m" ||
    normalized === "masculino" ||
    normalized === "hombre" ||
    normalized === "boy" ||
    normalized === "niño" ||
    normalized === "nino"
  ) {
    return "male";
  }
  if (
    normalized === "female" ||
    normalized === "f" ||
    normalized === "femenino" ||
    normalized === "mujer" ||
    normalized === "girl" ||
    normalized === "niña" ||
    normalized === "nina"
  ) {
    return "female";
  }
  return null;
}

export function positiveNumber(
  value: number | string | null | undefined,
): number | null {
  if (typeof value === "string") {
    if (value.trim() === "") return null;
    const parsed = Number(value);
    if (!Number.isFinite(parsed) || parsed <= 0) return null;
    return parsed;
  }
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
    return null;
  }
  return value;
}
