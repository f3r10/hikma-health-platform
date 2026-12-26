import {
  interpolateLms,
  measurementAtZ,
  WHO_CURVE_Z_SCORES,
  type WhoSex,
} from "./lms";
import {
  tableForAge,
  type WhoIndicatorId,
  type WhoReferenceId,
} from "./tables";

export type WhoCurvePoint = {
  x: number;
  sd3neg: number;
  sd2neg: number;
  sd1neg: number;
  median: number;
  sd1: number;
  sd2: number;
  sd3: number;
};

export type WhoGrowthCurve = {
  indicator: WhoIndicatorId;
  reference: WhoReferenceId;
  xUnit: "month" | "cm";
  points: WhoCurvePoint[];
};

/**
 * Reference curves at −3…+3 SD for one indicator. Age-based charts use the
 * child's current age band (0–60 vs 61+). Length/height charts use the
 * matching WHO table for the child's age.
 */
export function buildWhoGrowthCurve(input: {
  indicator: WhoIndicatorId;
  sex: WhoSex;
  ageMonths: number;
}): WhoGrowthCurve | null {
  const table = tableForAge(input.indicator, input.sex, input.ageMonths);
  if (!table) return null;

  const points: WhoCurvePoint[] = [];
  for (const row of table.rows) {
    const lms = interpolateLms(table.rows, row[0]);
    if (!lms) continue;
    const values = WHO_CURVE_Z_SCORES.map((z) => measurementAtZ(lms, z));
    if (values.some((value) => value == null || !Number.isFinite(value))) {
      continue;
    }
    const [sd3neg, sd2neg, sd1neg, median, sd1, sd2, sd3] = values as number[];
    points.push({
      x: row[0],
      sd3neg,
      sd2neg,
      sd1neg,
      median,
      sd1,
      sd2,
      sd3,
    });
  }

  if (points.length === 0) return null;
  return {
    indicator: input.indicator,
    reference: table.reference,
    xUnit: table.xUnit,
    points,
  };
}
