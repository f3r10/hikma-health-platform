import type { WhoIndicatorId, WhoReferenceId } from "./tables";

export type WhoGrowthCategoryId =
  | "severe_underweight"
  | "underweight"
  | "high_weight_for_age"
  | "very_high_weight_for_age"
  | "severe_stunting"
  | "stunting"
  | "tall"
  | "very_tall"
  | "severe_wasting"
  | "wasting"
  | "risk_of_overweight"
  | "overweight"
  | "obesity"
  | "severe_thinness"
  | "thinness"
  | "normal";

export type WhoGrowthClassification = {
  category: WhoGrowthCategoryId;
  color: string;
  backgroundColor: string;
};

type Palette = { color: string; backgroundColor: string };

const PALETTE: Record<WhoGrowthCategoryId, Palette> = {
  severe_underweight: { color: "#4A148C", backgroundColor: "#F3E5F5" },
  underweight: { color: "#0D47A1", backgroundColor: "#E3F2FD" },
  high_weight_for_age: { color: "#7A4F01", backgroundColor: "#FFF8E1" },
  very_high_weight_for_age: { color: "#9A3412", backgroundColor: "#FFF7ED" },
  severe_stunting: { color: "#4A148C", backgroundColor: "#F3E5F5" },
  stunting: { color: "#0D47A1", backgroundColor: "#E3F2FD" },
  tall: { color: "#0D47A1", backgroundColor: "#E3F2FD" },
  very_tall: { color: "#4A148C", backgroundColor: "#F3E5F5" },
  severe_wasting: { color: "#4A148C", backgroundColor: "#F3E5F5" },
  wasting: { color: "#0D47A1", backgroundColor: "#E3F2FD" },
  risk_of_overweight: { color: "#7A4F01", backgroundColor: "#FFF8E1" },
  overweight: { color: "#9A3412", backgroundColor: "#FFF7ED" },
  obesity: { color: "#991B1B", backgroundColor: "#FEF2F2" },
  severe_thinness: { color: "#4A148C", backgroundColor: "#F3E5F5" },
  thinness: { color: "#0D47A1", backgroundColor: "#E3F2FD" },
  normal: { color: "#1B5E20", backgroundColor: "#E8F5E9" },
};

/**
 * WHO clinical cut-offs.
 *
 * 0–5 years (and WFA through 10 years):
 *   WFA: <−3 severe underweight, <−2 underweight, >+2 / >+3 high weight-for-age
 *   HFA/LHFA: <−3 severe stunting, <−2 stunting, >+2 tall, >+3 very tall
 *   WFL/WFH/BFA 0–5: <−3 severe wasting, <−2 wasting, >+1 risk of overweight,
 *     >+2 overweight, >+3 obesity
 * 5–19 years BMI-for-age:
 *   <−3 severe thinness, <−2 thinness, >+1 overweight, >+2 obesity
 */
export function classifyWhoZ(
  indicator: WhoIndicatorId,
  z: number,
  reference: WhoReferenceId,
): WhoGrowthClassification {
  const category = categoryFor(indicator, z, reference);
  return { category, ...PALETTE[category] };
}

function categoryFor(
  indicator: WhoIndicatorId,
  z: number,
  reference: WhoReferenceId,
): WhoGrowthCategoryId {
  if (indicator === "wfa") {
    if (z < -3) return "severe_underweight";
    if (z < -2) return "underweight";
    if (z > 3) return "very_high_weight_for_age";
    if (z > 2) return "high_weight_for_age";
    return "normal";
  }

  if (indicator === "lhfa" || indicator === "hfa") {
    if (z < -3) return "severe_stunting";
    if (z < -2) return "stunting";
    if (z > 3) return "very_tall";
    if (z > 2) return "tall";
    return "normal";
  }

  if (indicator === "bfa" && reference === "who2007") {
    if (z < -3) return "severe_thinness";
    if (z < -2) return "thinness";
    if (z > 2) return "obesity";
    if (z > 1) return "overweight";
    return "normal";
  }

  // WFL / WFH / BMI-for-age 0–5
  if (z < -3) return "severe_wasting";
  if (z < -2) return "wasting";
  if (z > 3) return "obesity";
  if (z > 2) return "overweight";
  if (z > 1) return "risk_of_overweight";
  return "normal";
}
