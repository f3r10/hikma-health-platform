import { createServerFn } from "@tanstack/react-start";
import { clinicalMiddleware } from "@/middleware/auth";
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
        visitId: null,
        latestVitals: null,
        patient: null,
      };
    }

    const hub = await getStationHub(clinicId);
    let visitId: string | null = null;
    let latestVitals = null;
    let patient: {
      id: string;
      given_name: string | null;
      surname: string | null;
    } | null = null;

    if (data.patientId) {
      patient =
        (await db
          .selectFrom("patients")
          .select(["id", "given_name", "surname"])
          .where("id", "=", data.patientId)
          .where("is_deleted", "=", false)
          .executeTakeFirst()) ?? null;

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
      visitId,
      latestVitals,
      patient,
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
    return recordStationVitals({
      ...data,
      providerId: context.userId,
      providerName: "",
    });
  });

export const sendStationPatientToSpecialties = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      patientId: string;
      departmentIds: string[];
      visitId?: string | null;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return sendPatientToSpecialties({
      ...data,
      userId: context.userId,
      providerName: "",
    });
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
