import type { WhoSex } from "./lms";
import {
  bfaBoys0to60,
  bfaBoys61to228,
  bfaGirls0to60,
  bfaGirls61to228,
  hfaBoys61to228,
  hfaGirls61to228,
  lhfaBoys0to60,
  lhfaGirls0to60,
  type LmsRow,
  wfaBoys0to60,
  wfaBoys61to120,
  wfaGirls0to60,
  wfaGirls61to120,
  wfhBoys,
  wfhGirls,
  wflBoys,
  wflGirls,
} from "./lmsTables";

export type WhoIndicatorId = "wfa" | "lhfa" | "hfa" | "wfl" | "wfh" | "bfa";

export type WhoReferenceId = "cgs" | "who2007";

export type WhoTable = {
  indicator: WhoIndicatorId;
  reference: WhoReferenceId;
  xUnit: "month" | "cm";
  rows: readonly LmsRow[];
};

export function tableForAge(
  indicator: WhoIndicatorId,
  sex: WhoSex,
  ageMonths: number,
): WhoTable | null {
  if (indicator === "wfl") {
    if (ageMonths >= 24) return null;
    return {
      indicator,
      reference: "cgs",
      xUnit: "cm",
      rows: sex === "male" ? wflBoys : wflGirls,
    };
  }
  if (indicator === "wfh") {
    if (ageMonths < 24 || ageMonths >= 61) return null;
    return {
      indicator,
      reference: "cgs",
      xUnit: "cm",
      rows: sex === "male" ? wfhBoys : wfhGirls,
    };
  }

  if (ageMonths < 61) {
    if (indicator === "hfa") return null;
    if (indicator === "wfa") {
      return {
        indicator,
        reference: "cgs",
        xUnit: "month",
        rows: sex === "male" ? wfaBoys0to60 : wfaGirls0to60,
      };
    }
    if (indicator === "lhfa") {
      return {
        indicator,
        reference: "cgs",
        xUnit: "month",
        rows: sex === "male" ? lhfaBoys0to60 : lhfaGirls0to60,
      };
    }
    if (indicator === "bfa") {
      return {
        indicator,
        reference: "cgs",
        xUnit: "month",
        rows: sex === "male" ? bfaBoys0to60 : bfaGirls0to60,
      };
    }
    return null;
  }

  if (indicator === "lhfa" || indicator === "wfl" || indicator === "wfh") {
    return null;
  }
  if (indicator === "wfa") {
    // WHO weight-for-age 5–10 years is tabulated through month 120.
    // Age in days / 30.4375 can sit a fraction past 120 on the 10th birthday.
    if (ageMonths >= 121) return null;
    return {
      indicator,
      reference: "who2007",
      xUnit: "month",
      rows: sex === "male" ? wfaBoys61to120 : wfaGirls61to120,
    };
  }
  if (indicator === "hfa") {
    return {
      indicator,
      reference: "who2007",
      xUnit: "month",
      rows: sex === "male" ? hfaBoys61to228 : hfaGirls61to228,
    };
  }
  if (indicator === "bfa") {
    return {
      indicator,
      reference: "who2007",
      xUnit: "month",
      rows: sex === "male" ? bfaBoys61to228 : bfaGirls61to228,
    };
  }
  return null;
}

export function indicatorsForAge(ageMonths: number): WhoIndicatorId[] {
  if (ageMonths < 0) return [];
  if (ageMonths < 24) return ["wfa", "lhfa", "wfl", "bfa"];
  if (ageMonths < 61) return ["wfa", "lhfa", "wfh", "bfa"];
  if (ageMonths < 121) return ["wfa", "hfa", "bfa"];
  return ["hfa", "bfa"];
}

export function isWeightBased(indicator: WhoIndicatorId): boolean {
  return indicator === "wfa" || indicator === "wfl" || indicator === "wfh" || indicator === "bfa";
}
