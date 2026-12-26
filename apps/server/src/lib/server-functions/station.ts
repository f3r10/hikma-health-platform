import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import { clinicalMiddleware } from "@/middleware/auth";
import { LANGUAGE_COOKIE, resolveServerLanguage } from "@/i18n/language";
import { en, es } from "@/i18n/resources";
import {
  TRIAGE_UNSTAFFED_SPECIALTY_ERROR,
  TRIAGE_VITALS_INVALID_ERROR,
  TRIAGE_VITALS_REQUIRED_ERROR,
  type TriageVitalField,
} from "@/lib/station-triage-rules";
import Clinic from "@/models/clinic";
import {
  completeSpecialtyAppointment,
  ensureTodayVisit,
  getLatestStationVitals,
  getPharmacyQueue,
  getSpecialtyQueue,
  getStationHub,
  quickRegisterStationPatient,
  recordStationVitals,
  resolveActiveClinicId,
  sendPatientToSpecialties,
  type StationVitalsInput,
} from "@/lib/station-flow";
import {
  claimSpecialtyAppointment,
  getSpecialtyDutyState,
  reassignSpecialtyAppointment,
  setDoctorOnDuty,
} from "@/lib/station-duty";
import { ecuadorProfileEnabled } from "@hikmahealth/ecuador";
import { getTriageSpecialtyLoads } from "@/lib/station-crowding-load";
import db from "@/db";

async function loadClinics() {
  const clinics = await Clinic.getAll({ includeUsers: false });
  return clinics.map((clinic) => ({
    id: clinic.id,
    name: clinic.name ?? "",
  }));
}

export const getStationBootstrap = createServerFn({ method: "GET" })
  .validator(
    (data: { clinicId?: string | null; userClinicId?: string | null }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    const clinics = await loadClinics();
    const clinicId = resolveActiveClinicId(
      clinics,
      data.clinicId,
      data.userClinicId,
    );
    if (!clinicId) {
      return { clinics, clinicId: null, hub: null };
    }
    const hub = await getStationHub(clinicId, db, context.userId);
    return { clinics, clinicId, hub };
  });

export const getStationTriageContext = createServerFn({ method: "GET" })
  .validator(
    (data: {
      clinicId?: string | null;
      userClinicId?: string | null;
      patientId?: string | null;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    const clinics = await loadClinics();
    const clinicId = resolveActiveClinicId(
      clinics,
      data.clinicId,
      data.userClinicId,
    );
    if (!clinicId) {
      return {
        clinics,
        clinicId: null,
        specialties: [],
        specialtyLoads: [],
        visitId: null,
        latestVitals: null,
        patient: null,
        ecuadorProfile: ecuadorProfileEnabled(),
      };
    }

    const hub = await getStationHub(clinicId);
    const specialtyLoads = await getTriageSpecialtyLoads(clinicId);
    let visitId: string | null = null;
    let latestVitals = null;
    let patient: {
      id: string;
      given_name: string | null;
      surname: string | null;
      dateOfBirth: string | null;
      sex: string | null;
    } | null = null;

    if (data.patientId) {
      const row =
        (await db
          .selectFrom("patients")
          .select(["id", "given_name", "surname", "date_of_birth", "sex"])
          .where("id", "=", data.patientId)
          .where("is_deleted", "=", false)
          .executeTakeFirst()) ?? null;
      patient = row
        ? {
            id: row.id,
            given_name: row.given_name,
            surname: row.surname,
            dateOfBirth: civilDateOnly(row.date_of_birth),
            sex: row.sex,
          }
        : null;

      if (patient && context.userId) {
        visitId = await ensureTodayVisit({
          clinicId,
          patientId: patient.id,
          providerId: context.userId,
          providerName: "",
        });
        latestVitals = await getLatestStationVitals(patient.id, visitId);
      }
    }

    return {
      clinics,
      clinicId,
      specialties: hub.specialties,
      specialtyLoads,
      visitId,
      latestVitals,
      patient,
      ecuadorProfile: ecuadorProfileEnabled(),
    };
  });

export const getStationTriageSpecialtyLoads = createServerFn({ method: "GET" })
  .validator(
    (data: { clinicId?: string | null; userClinicId?: string | null }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data }) => {
    const clinics = await loadClinics();
    const clinicId = resolveActiveClinicId(
      clinics,
      data.clinicId,
      data.userClinicId,
    );
    if (!clinicId) {
      return { clinicId: null, specialtyLoads: [] };
    }
    return {
      clinicId,
      specialtyLoads: await getTriageSpecialtyLoads(clinicId),
    };
  });

export const registerStationPatient = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      givenName: string;
      surname: string;
      dateOfBirth?: string | null;
      sex?: string | null;
      phone?: string | null;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return quickRegisterStationPatient({
      ...data,
      recordedByUserId: context.userId,
    });
  });

export const saveStationVitals = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      patientId: string;
      visitId?: string | null;
      vitals: StationVitalsInput;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    try {
      return await recordStationVitals({
        ...data,
        providerId: context.userId,
        providerName: "",
      });
    } catch (error) {
      throw localizedTriageError(error);
    }
  });

const TRIAGE_VITAL_FIELD_COPY_KEYS: Record<
  TriageVitalField,
  | "systolic"
  | "diastolic"
  | "heartRate"
  | "temperature"
  | "oxygen"
  | "respiratoryRate"
  | "weight"
  | "height"
  | "pain"
> = {
  systolic_bp: "systolic",
  diastolic_bp: "diastolic",
  heart_rate: "heartRate",
  temperature_celsius: "temperature",
  oxygen_saturation: "oxygen",
  respiratory_rate: "respiratoryRate",
  weight_kg: "weight",
  height_cm: "height",
  pain_level: "pain",
};

function localizedVitalFieldList(
  fields: string,
  copy: typeof es.station.triage,
): string {
  return fields
    .split(",")
    .map((field) => field.trim())
    .filter(Boolean)
    .map((field) => {
      const key = TRIAGE_VITAL_FIELD_COPY_KEYS[field as TriageVitalField];
      return key ? copy[key] : field;
    })
    .join(", ");
}

function localizedTriageError(error: unknown): Error {
  const language = resolveServerLanguage(getCookie(LANGUAGE_COOKIE));
  const copy = language === "en" ? en.station.triage : es.station.triage;
  const message = error instanceof Error ? error.message : "";
  if (
    message === TRIAGE_VITALS_REQUIRED_ERROR ||
    message.startsWith(`${TRIAGE_VITALS_REQUIRED_ERROR}:`)
  ) {
    const fields = message.includes(":")
      ? localizedVitalFieldList(message.slice(message.indexOf(":") + 1), copy)
      : "";
    return new Error(
      fields ? `${copy.vitalsRequired} ${fields}` : copy.vitalsRequired,
    );
  }
  if (
    message === TRIAGE_VITALS_INVALID_ERROR ||
    message.startsWith(`${TRIAGE_VITALS_INVALID_ERROR}:`)
  ) {
    const fields = message.includes(":")
      ? localizedVitalFieldList(message.slice(message.indexOf(":") + 1), copy)
      : "";
    return new Error(
      fields ? `${copy.vitalsInvalid} ${fields}` : copy.vitalsInvalid,
    );
  }
  if (message === TRIAGE_UNSTAFFED_SPECIALTY_ERROR) {
    return new Error(copy.unstaffedSpecialty);
  }
  return error instanceof Error ? error : new Error(String(error));
}

export const sendStationPatientToSpecialties = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      patientId: string;
      departmentIds: string[];
      visitId?: string | null;
      vitals?: StationVitalsInput | null;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    try {
      return await sendPatientToSpecialties({
        ...data,
        userId: context.userId,
        providerName: "",
      });
    } catch (error) {
      throw localizedTriageError(error);
    }
  });

export const getStationSpecialtyQueue = createServerFn({ method: "GET" })
  .validator(
    (data: {
      clinicId?: string | null;
      userClinicId?: string | null;
      departmentId: string;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    const clinics = await loadClinics();
    const clinicId = resolveActiveClinicId(
      clinics,
      data.clinicId,
      data.userClinicId,
    );
    if (!clinicId) {
      return {
        clinics,
        clinicId: null,
        department: null,
        waiting: [],
        attended: [],
        onDutyDoctors: [],
        brigadeProviders: [],
        reassignCandidates: [],
        currentUserOnDuty: false,
        currentUserAssigned: false,
        currentUserCanToggleDuty: false,
        specialtyHasAssignments: false,
        brigadeHasAssignments: false,
        currentUserId: context.userId,
      };
    }
    const queue = await getSpecialtyQueue(clinicId, data.departmentId);
    const duty = queue.department
      ? await getSpecialtyDutyState({
          clinicId,
          departmentId: data.departmentId,
          currentUserId: context.userId,
        })
      : {
          onDutyDoctors: [],
          brigadeProviders: [],
          reassignCandidates: [],
          currentUserOnDuty: false,
          currentUserAssigned: false,
          currentUserCanToggleDuty: false,
          specialtyHasAssignments: false,
          brigadeHasAssignments: false,
        };
    return {
      clinics,
      clinicId,
      ...queue,
      ...duty,
      currentUserId: context.userId,
    };
  });

export const completeStationSpecialty = createServerFn({ method: "POST" })
  .validator(
    (data: {
      appointmentId: string;
      clinicId: string;
      departmentId: string;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return completeSpecialtyAppointment({
      ...data,
      seenByUserId: context.userId,
    });
  });

export const setStationSpecialtyOnDuty = createServerFn({ method: "POST" })
  .validator(
    (data: { clinicId: string; departmentId: string; onDuty: boolean }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return setDoctorOnDuty({
      ...data,
      userId: context.userId,
    });
  });

export const claimStationSpecialtyAppointment = createServerFn({
  method: "POST",
})
  .validator(
    (data: {
      appointmentId: string;
      clinicId: string;
      departmentId: string;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return claimSpecialtyAppointment({
      ...data,
      userId: context.userId,
    });
  });

export const reassignStationSpecialtyAppointment = createServerFn({
  method: "POST",
})
  .validator(
    (data: {
      appointmentId: string;
      clinicId: string;
      departmentId: string;
      providerId: string | null;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return reassignSpecialtyAppointment(data);
  });

/** Civil YYYY-MM-DD. A Date from the driver is read in UTC so the day does not shift. */
function civilDateOnly(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) {
    if (Number.isNaN(value.getTime())) return null;
    const year = value.getUTCFullYear();
    const month = String(value.getUTCMonth() + 1).padStart(2, "0");
    const day = String(value.getUTCDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  const matched = /^(\d{4}-\d{2}-\d{2})/.exec(String(value));
  return matched ? matched[1] : null;
}

export const getStationPharmacyQueue = createServerFn({ method: "GET" })
  .validator(
    (data: { clinicId?: string | null; userClinicId?: string | null }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data }) => {
    const clinics = await loadClinics();
    const clinicId = resolveActiveClinicId(
      clinics,
      data.clinicId,
      data.userClinicId,
    );
    if (!clinicId) {
      return { clinics, clinicId: null, items: [] };
    }
    const items = await getPharmacyQueue(clinicId);
    return { clinics, clinicId, items };
  });
