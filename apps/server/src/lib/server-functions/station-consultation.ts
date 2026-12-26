import {
  type SaveConsultationPrescriptionItem,
  getSpecialtyConsultation,
  saveConsultationEvent,
  saveConsultationPrescription,
  updateConsultationEvent,
} from "@/lib/station-consultation";
import { resolveActiveClinicId } from "@/lib/station-flow";
import { clinicalMiddleware } from "@/middleware/auth";
import Clinic from "@/models/clinic";
import { createServerFn } from "@tanstack/react-start";

async function loadClinics() {
  const clinics = await Clinic.getAll({ includeUsers: false });
  return clinics.map((clinic) => ({
    id: clinic.id,
    name: clinic.name ?? "",
  }));
}

export const getStationConsultation = createServerFn({ method: "GET" })
  .validator(
    (data: {
      clinicId?: string | null;
      userClinicId?: string | null;
      departmentId: string;
      appointmentId: string;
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
    const viewer = {
      userId: context.userId ?? null,
      role: context.role ?? null,
    };
    if (!clinicId) {
      return { clinics, clinicId: null, workspace: null, viewer };
    }
    const workspace = await getSpecialtyConsultation({
      clinicId,
      departmentId: data.departmentId,
      appointmentId: data.appointmentId,
    });
    return { clinics, clinicId, workspace, viewer };
  });

export const saveStationConsultationEvent = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      departmentId: string;
      appointmentId: string;
      formId: string;
      values: Record<string, unknown>;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return saveConsultationEvent({
      ...data,
      recordedByUserId: context.userId,
    });
  });

export const updateStationConsultationEvent = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      departmentId: string;
      appointmentId: string;
      eventId: string;
      values: Record<string, unknown>;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId || !context.role) {
      throw new Error("Unauthorized");
    }
    return updateConsultationEvent({
      ...data,
      editorUserId: context.userId,
      editorRole: context.role,
    });
  });

export const saveStationConsultationPrescription = createServerFn({
  method: "POST",
})
  .validator(
    (data: {
      clinicId: string;
      departmentId: string;
      appointmentId: string;
      notes?: string | null;
      items: SaveConsultationPrescriptionItem[];
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId) {
      throw new Error("Unauthorized");
    }
    return saveConsultationPrescription({
      ...data,
      providerId: context.userId,
    });
  });
