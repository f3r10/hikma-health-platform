/**
 * Client-safe crowding helpers for Enfermería / Triaje.
 *
 * Keep this module free of database, `pg`, and other server-only imports so
 * the triage page can compute the advisory banner in the browser.
 */

export const CROWDING_WAITING_PER_ON_DUTY = 10;

const MEDICAL_CARE_NAME = /atenci[oó]n m[eé]dica|medical care/i;

export type TriageSpecialtyLoad = {
  id: string;
  name: string;
  code: string | null;
  waitingCount: number;
  onDutyCount: number;
  crowded: boolean;
  isMedicalCare: boolean;
  assignedStaffCount: number;
  unstaffed: boolean;
};

export type TriageCrowdingWarning =
  | { kind: "none" }
  | {
      kind: "suggest-medical" | "high-load";
      crowded: TriageSpecialtyLoad[];
      medicalCareName: string | null;
    };

export function isSpecialtyCrowded(
  waitingCount: number,
  onDutyCount: number,
): boolean {
  const waiting = Number.isFinite(waitingCount) ? Math.max(0, waitingCount) : 0;
  const onDuty = Number.isFinite(onDutyCount) ? Math.max(0, onDutyCount) : 0;
  if (onDuty > 0) {
    return waiting > CROWDING_WAITING_PER_ON_DUTY * onDuty;
  }
  return waiting > CROWDING_WAITING_PER_ON_DUTY;
}

export function isMedicalCareDepartment(department: {
  name: string;
  code: string | null;
}): boolean {
  const code = department.code?.trim().toUpperCase() ?? "";
  if (code === "MED") return true;
  return MEDICAL_CARE_NAME.test(department.name);
}

export function buildTriageCrowdingWarning(
  specialties: TriageSpecialtyLoad[],
  selectedIds: string[],
): TriageCrowdingWarning {
  const selected = new Set(selectedIds);
  const crowded = specialties.filter(
    (specialty) => selected.has(specialty.id) && specialty.crowded,
  );
  if (crowded.length === 0) {
    return { kind: "none" };
  }

  const medicalCare =
    specialties.find((specialty) => specialty.isMedicalCare) ?? null;
  const medicalSelected = Boolean(medicalCare && selected.has(medicalCare.id));
  const medicalCrowded = Boolean(medicalCare?.crowded);

  if (medicalCare && !medicalCrowded && !medicalSelected) {
    return {
      kind: "suggest-medical",
      crowded,
      medicalCareName: medicalCare.name,
    };
  }

  return {
    kind: "high-load",
    crowded,
    medicalCareName: medicalCare?.name ?? null,
  };
}
