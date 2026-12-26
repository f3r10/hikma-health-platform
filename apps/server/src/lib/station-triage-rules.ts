/**
 * Client-safe Enfermería / Triaje routing and vitals rules.
 *
 * Keep this module free of database imports so the triage page can apply the
 * same checks the server enforces.
 */

export type StationTriageVitalsInput = {
  systolic_bp?: number | null;
  diastolic_bp?: number | null;
  bp_position?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  heart_rate?: number | null;
  pulse_rate?: number | null;
  oxygen_saturation?: number | null;
  respiratory_rate?: number | null;
  temperature_celsius?: number | null;
  pain_level?: number | null;
};

export const TRIAGE_VITALS_REQUIRED_ERROR =
  "Complete every vital sign before saving or sending the patient";

export const TRIAGE_VITALS_INVALID_ERROR =
  "Enter a valid value for every vital sign";

export const TRIAGE_UNSTAFFED_SPECIALTY_ERROR =
  "Cannot send the patient to a specialty with no assigned staff";

/** Vital-sign fields shown on the Enfermería / Triaje form. Pain stays optional. */
export const REQUIRED_TRIAGE_VITAL_FIELDS = [
  "systolic_bp",
  "diastolic_bp",
  "heart_rate",
  "temperature_celsius",
  "oxygen_saturation",
  "respiratory_rate",
  "weight_kg",
  "height_cm",
] as const;

export type RequiredTriageVitalField =
  (typeof REQUIRED_TRIAGE_VITAL_FIELDS)[number];

export type TriageVitalField = RequiredTriageVitalField | "pain_level";

export type TriageVitalIssue = {
  field: TriageVitalField;
  kind: "missing" | "invalid";
};

const VITAL_RANGES: Record<
  TriageVitalField,
  { min: number; max: number }
> = {
  systolic_bp: { min: 40, max: 300 },
  diastolic_bp: { min: 20, max: 200 },
  heart_rate: { min: 20, max: 250 },
  temperature_celsius: { min: 30, max: 45 },
  oxygen_saturation: { min: 50, max: 100 },
  respiratory_rate: { min: 4, max: 80 },
  weight_kg: { min: 0.5, max: 500 },
  height_cm: { min: 20, max: 250 },
  pain_level: { min: 0, max: 10 },
};

function numericVitalValue(value: unknown): number | null {
  if (value == null || value === "") return null;
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : Number.NaN;
  }
  if (typeof value === "number") {
    return Number.isFinite(value) ? value : Number.NaN;
  }
  return Number.NaN;
}

function isBlankVitalValue(value: unknown): boolean {
  if (value == null) return true;
  if (typeof value === "string") return value.trim().length === 0;
  return false;
}

export function stationVitalsHaveAnyValue(
  vitals?: StationTriageVitalsInput | null,
): boolean {
  if (!vitals) return false;
  return REQUIRED_TRIAGE_VITAL_FIELDS.some(
    (field) => !isBlankVitalValue(vitals[field]),
  );
}

export function inspectStationTriageVitals(
  vitals?: StationTriageVitalsInput | null,
): {
  complete: boolean;
  anyRequiredValue: boolean;
  issues: TriageVitalIssue[];
} {
  const issues: TriageVitalIssue[] = [];
  const source = vitals ?? {};

  for (const field of REQUIRED_TRIAGE_VITAL_FIELDS) {
    const raw = source[field];
    if (isBlankVitalValue(raw)) {
      issues.push({ field, kind: "missing" });
      continue;
    }
    const value = numericVitalValue(raw);
    const range = VITAL_RANGES[field];
    if (
      value == null ||
      Number.isNaN(value) ||
      value < range.min ||
      value > range.max
    ) {
      issues.push({ field, kind: "invalid" });
    }
  }

  const systolic = numericVitalValue(source.systolic_bp);
  const diastolic = numericVitalValue(source.diastolic_bp);
  if (
    systolic != null &&
    diastolic != null &&
    !Number.isNaN(systolic) &&
    !Number.isNaN(diastolic) &&
    systolic <= diastolic
  ) {
    if (!issues.some((issue) => issue.field === "systolic_bp")) {
      issues.push({ field: "systolic_bp", kind: "invalid" });
    }
    if (!issues.some((issue) => issue.field === "diastolic_bp")) {
      issues.push({ field: "diastolic_bp", kind: "invalid" });
    }
  }

  if (!isBlankVitalValue(source.pain_level)) {
    const pain = numericVitalValue(source.pain_level);
    const range = VITAL_RANGES.pain_level;
    if (
      pain == null ||
      Number.isNaN(pain) ||
      pain < range.min ||
      pain > range.max
    ) {
      issues.push({ field: "pain_level", kind: "invalid" });
    }
  }

  return {
    complete: issues.length === 0,
    anyRequiredValue: stationVitalsHaveAnyValue(source),
    issues,
  };
}

export function triageVitalsValidationError(
  issues: TriageVitalIssue[],
): string {
  const missing = issues
    .filter((issue) => issue.kind === "missing")
    .map((issue) => issue.field);
  if (missing.length > 0) {
    return `${TRIAGE_VITALS_REQUIRED_ERROR}: ${missing.join(", ")}`;
  }
  const invalid = issues
    .filter((issue) => issue.kind === "invalid")
    .map((issue) => issue.field);
  return `${TRIAGE_VITALS_INVALID_ERROR}: ${invalid.join(", ")}`;
}

export function assertCompleteStationTriageVitals(
  vitals?: StationTriageVitalsInput | null,
): void {
  const inspection = inspectStationTriageVitals(vitals);
  if (!inspection.complete) {
    throw new Error(triageVitalsValidationError(inspection.issues));
  }
}

/**
 * Once any active department in the brigade has assigned staff, a specialty
 * with zero assigned users cannot receive triage routing. Legacy brigades
 * with no assignments at all stay fully routable.
 */
export function specialtyRoutingBlocked(input: {
  brigadeHasAssignments: boolean;
  assignedStaffCount: number;
}): boolean {
  if (!input.brigadeHasAssignments) return false;
  return input.assignedStaffCount <= 0;
}
