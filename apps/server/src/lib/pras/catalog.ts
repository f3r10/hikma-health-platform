import Language from "@/models/language";

/**
 * Hikma-Ecuador PRAS clinic areas and role profiles.
 *
 * Opt-in. Nothing in this module writes to the database, and nothing calls it
 * on server start, so upstream clinics are unchanged until an admin asks.
 *
 * Labels follow `Language.TranslationObject` (`en` / `es`, English fallback
 * via `Language.getTranslation`). Department rows store the Spanish name,
 * because `clinic_departments.name` is the single string the admin UI and
 * mobile render. Both languages are kept on the row's `metadata.pras.labels`.
 *
 * Profiles only set flags that already exist on `user_clinic_permissions`.
 * Gaps that those flags cannot express are listed in `PRAS_GAPS`.
 */

export const PRAS_PERMISSION_KEYS = [
  "can_register_patients",
  "can_view_history",
  "can_edit_records",
  "can_delete_records",
  "is_clinic_admin",
  "can_edit_other_provider_event",
  "can_download_patient_reports",
  "can_prescribe_medications",
  "can_dispense_medications",
  "can_delete_patient_visits",
  "can_delete_patient_records",
] as const;

export type PrasPermissionKey = (typeof PRAS_PERMISSION_KEYS)[number];
export type PrasPermissionFlags = Record<PrasPermissionKey, boolean>;

const NO_PERMISSIONS: PrasPermissionFlags = {
  can_register_patients: false,
  can_view_history: false,
  can_edit_records: false,
  can_delete_records: false,
  is_clinic_admin: false,
  can_edit_other_provider_event: false,
  can_download_patient_reports: false,
  can_prescribe_medications: false,
  can_dispense_medications: false,
  can_delete_patient_visits: false,
  can_delete_patient_records: false,
};

export type PrasDepartment = {
  /** Stable identity within a clinic. Re-running the seed matches on this. */
  code: string;
  name: Language.TranslationObject;
  description: Language.TranslationObject;
  can_dispense_medications: boolean;
  can_perform_labs: boolean;
  can_perform_imaging: boolean;
};

export const PRAS_DEPARTMENTS: readonly PrasDepartment[] = [
  {
    code: "ENF",
    name: { en: "Nursing / triage", es: "Enfermería / triaje" },
    description: {
      en: "Registration, vitals and triage.",
      es: "Registro, signos vitales y triaje.",
    },
    can_dispense_medications: false,
    can_perform_labs: false,
    can_perform_imaging: false,
  },
  {
    code: "MED",
    name: { en: "Medical care", es: "Atención médica" },
    description: {
      en: "Consultations, diagnoses and prescriptions.",
      es: "Consultas, diagnósticos y prescripciones.",
    },
    can_dispense_medications: false,
    can_perform_labs: false,
    can_perform_imaging: false,
  },
  {
    code: "NUT",
    name: { en: "Nutrition", es: "Nutrición" },
    description: {
      en: "Nutrition care.",
      es: "Atención nutricional.",
    },
    can_dispense_medications: false,
    can_perform_labs: false,
    can_perform_imaging: false,
  },
  {
    code: "PSI",
    name: { en: "Psychology", es: "Psicología" },
    description: {
      en: "Psychology care.",
      es: "Atención psicológica.",
    },
    can_dispense_medications: false,
    can_perform_labs: false,
    can_perform_imaging: false,
  },
  {
    code: "ODO",
    name: { en: "Dentistry", es: "Odontología" },
    description: {
      en: "Dental care.",
      es: "Atención odontológica.",
    },
    can_dispense_medications: false,
    can_perform_labs: false,
    can_perform_imaging: false,
  },
  {
    code: "FAR",
    name: { en: "Pharmacy", es: "Farmacia" },
    description: {
      en: "Dispensing. Inventory management is a separate brigade-admin grant.",
      es: "Dispensación. El inventario sigue siendo un permiso de administración de la brigada.",
    },
    can_dispense_medications: true,
    can_perform_labs: false,
    can_perform_imaging: false,
  },
];

export const PRAS_PROFILE_IDS = ["enfermeria", "medico", "farmacia"] as const;
export type PrasProfileId = (typeof PRAS_PROFILE_IDS)[number];

export type PrasProfile = {
  id: PrasProfileId;
  label: Language.TranslationObject;
  summary: Language.TranslationObject;
  permissions: PrasPermissionFlags;
};

export const PRAS_PROFILES: readonly PrasProfile[] = [
  {
    id: "enfermeria",
    label: { en: "Nursing", es: "Enfermería" },
    summary: {
      en: "Register patients and record vitals or triage. Cannot prescribe or dispense.",
      es: "Registra pacientes y signos vitales o triaje. No prescribe ni dispensa.",
    },
    permissions: {
      ...NO_PERMISSIONS,
      // Chart access is required to open a patient and record vitals.
      can_register_patients: true,
      can_view_history: true,
      // vitals:create / vitals:edit. Also grants visits, events, diagnoses
      // and appointments — see PRAS_GAPS.
      can_edit_records: true,
    },
  },
  {
    id: "medico",
    label: { en: "Physician", es: "Médico" },
    summary: {
      en: "Read patients and write consultations, diagnoses and prescriptions.",
      es: "Lee pacientes y escribe consultas, diagnósticos y prescripciones.",
    },
    permissions: {
      ...NO_PERMISSIONS,
      can_view_history: true,
      can_edit_records: true,
      can_prescribe_medications: true,
    },
  },
  {
    id: "farmacia",
    label: { en: "Pharmacy", es: "Farmacia" },
    summary: {
      en: "View prescriptions and dispense. Does not manage inventory.",
      es: "Ve prescripciones y dispensa. No administra el inventario.",
    },
    permissions: {
      ...NO_PERMISSIONS,
      // Prescriptions are read from the patient chart.
      can_view_history: true,
      can_dispense_medications: true,
    },
  },
];

export type PrasGap = {
  id: string;
  profiles: readonly PrasProfileId[];
  summary: string;
};

/**
 * Work the six areas need that the existing flags cannot express on their own.
 * Reported instead of adding columns.
 */
export const PRAS_GAPS: readonly PrasGap[] = [
  {
    id: "vitals-share-edit-records",
    profiles: ["enfermeria", "medico"],
    summary:
      "Recording vitals uses can_edit_records. On mobile that same flag also authorizes visits, events, diagnoses and appointments. There is no triage-only flag, so Enfermería can write those records too.",
  },
  {
    id: "chart-read-is-full-history",
    profiles: ["enfermeria", "farmacia"],
    summary:
      "Opening a patient to record vitals or read a prescription requires can_view_history. That flag exposes the whole chart, not vitals or prescriptions alone.",
  },
  {
    id: "consultations-share-edit-records",
    profiles: ["medico"],
    summary:
      "Consultations and diagnoses are both can_edit_records. There is no separate flag for either, and the grant includes vitals, events and appointments.",
  },
  {
    id: "prescribe-not-enforced-on-web",
    profiles: ["medico"],
    summary:
      "can_prescribe_medications is enforced on mobile (prescription create, edit and status). Prescription.API.save does not check it, and prescription item writes check is_clinic_admin instead. A Médico profile is not a clinic admin, so those web item writes stay denied.",
  },
  {
    id: "inventory-requires-clinic-admin",
    profiles: ["farmacia"],
    summary:
      "Stock changes in clinic inventory, drug batches and the drug catalogue check is_clinic_admin. On mobile that flag grants every other permission, so Farmacia is not given it. There is no inventory column. inventory-transactions.ts checks can_manage_inventory, which is not a column, so that check cannot succeed. Dispensing is can_dispense_medications; inventory stays with clinic admins.",
  },
  {
    id: "dispense-not-enforced-on-server-writes",
    profiles: ["farmacia"],
    summary:
      "Mobile prescription:dispense checks can_dispense_medications. DispensingRecord writes do not check that flag.",
  },
  {
    id: "areas-are-not-permissions",
    profiles: [],
    summary:
      "Nutrición, Psicología and Odontología are departments only. Permissions are per clinic, not per department, and no flag distinguishes those areas from nursing or medical care, so they have no profile.",
  },
];

export const PRAS_METADATA_KEY = "pras";

/** Spanish by default: these labels are for Ecuadorian clinics. */
export function prasLabel(
  labels: Language.TranslationObject,
  language = "es",
): string {
  return Language.getTranslation(labels, language);
}

export function isPrasProfileId(value: string): value is PrasProfileId {
  return (PRAS_PROFILE_IDS as readonly string[]).includes(value);
}

export function profileById(id: string): PrasProfile {
  const profile = PRAS_PROFILES.find((item) => item.id === id);
  if (!profile) {
    throw new Error(
      `Unknown PRAS profile "${id}". Expected one of: ${PRAS_PROFILE_IDS.join(", ")}.`,
    );
  }
  return profile;
}

export function permissionsForProfile(id: string): PrasPermissionFlags {
  return { ...profileById(id).permissions };
}

export function normalizeDepartmentCode(
  code: string | null | undefined,
): string | null {
  if (!code) return null;
  const normalized = code.trim().toUpperCase();
  return normalized.length > 0 ? normalized : null;
}

export type DepartmentSnapshot = {
  id: string;
  code: string | null;
  is_deleted: boolean;
};

export type DepartmentPlanAction = "create" | "update" | "revive";

export type DepartmentPlanStep = {
  action: DepartmentPlanAction;
  /** Present for update and revive. Create assigns an id at write time. */
  id?: string;
  department: PrasDepartment;
};

/**
 * Match PRAS areas to existing rows by code (case-insensitive).
 *
 * A live row wins over a soft-deleted one. The first row in `existing` wins
 * when several share a code — callers pass oldest-first. Other departments
 * are left out of the plan. Running the plan twice against the rows it
 * produces does not create anything.
 */
export function planPrasDepartments(
  existing: readonly DepartmentSnapshot[],
): DepartmentPlanStep[] {
  const byCode = new Map<string, DepartmentSnapshot[]>();
  for (const row of existing) {
    const code = normalizeDepartmentCode(row.code);
    if (!code) continue;
    const matches = byCode.get(code) ?? [];
    matches.push(row);
    byCode.set(code, matches);
  }

  return PRAS_DEPARTMENTS.map((department) => {
    const matches = byCode.get(department.code) ?? [];
    const live = matches.find((row) => !row.is_deleted);
    if (live) return { action: "update", id: live.id, department };
    const deleted = matches.find((row) => row.is_deleted);
    if (deleted) return { action: "revive", id: deleted.id, department };
    return { action: "create", department };
  });
}

export function asMetadataRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === "object" && !Array.isArray(value)) {
    return { ...(value as Record<string, unknown>) };
  }
  if (typeof value === "string") {
    try {
      return asMetadataRecord(JSON.parse(value));
    } catch {
      return {};
    }
  }
  return {};
}

/** Keep unrelated metadata keys. Replace only the PRAS label block. */
export function mergePrasMetadata(
  existing: unknown,
  department: PrasDepartment,
): Record<string, unknown> {
  return {
    ...asMetadataRecord(existing),
    [PRAS_METADATA_KEY]: {
      code: department.code,
      labels: department.name,
      descriptions: department.description,
    },
  };
}
