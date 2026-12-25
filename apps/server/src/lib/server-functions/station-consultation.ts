import { createServerFn } from "@tanstack/react-start";
import { clinicalMiddleware } from "@/middleware/auth";
import Clinic from "@/models/clinic";
import { resolveActiveClinicId } from "@/lib/station-flow";
import {
  getSpecialtyConsultation,
  saveConsultationEvent,
  saveConsultationPrescription,
  type SaveConsultationPrescriptionItem,
} from "@/lib/station-consultation";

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
  .handler(async ({ data }) => {
    const clinics = await loadClinics();
    const clinicId = resolveActiveClinicId(
      clinics,
      data.clinicId,
      data.userClinicId,
    );
    if (!clinicId) {
      return { clinics, clinicId: null, workspace: null };
    }
    const workspace = await getSpecialtyConsultation({
      clinicId,
      departmentId: data.departmentId,
      appointmentId: data.appointmentId,
    });
    return { clinics, clinicId, workspace };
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
