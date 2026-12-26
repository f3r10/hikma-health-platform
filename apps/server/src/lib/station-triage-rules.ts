/**
 * Client-safe Enfermería / Triaje routing rules.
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
  "Record vital signs before sending the patient to a specialty";

export const TRIAGE_UNSTAFFED_SPECIALTY_ERROR =
  "Cannot send the patient to a specialty with no assigned staff";

const VITAL_VALUE_KEYS = [
  "systolic_bp",
  "diastolic_bp",
  "bp_position",
  "height_cm",
  "weight_kg",
  "heart_rate",
  "pulse_rate",
  "oxygen_saturation",
  "respiratory_rate",
  "temperature_celsius",
  "pain_level",
] as const satisfies ReadonlyArray<keyof StationTriageVitalsInput>;

export function stationVitalsHaveAnyValue(
  vitals?: StationTriageVitalsInput | null,
): boolean {
  if (!vitals) return false;
  return VITAL_VALUE_KEYS.some((key) => {
    const value = vitals[key];
    if (value == null) return false;
    if (typeof value === "string") return value.trim().length > 0;
    return Number.isFinite(value);
  });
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
