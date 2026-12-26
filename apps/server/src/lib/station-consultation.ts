/**
 * Specialty consultation workspace on the existing events / prescriptions
 * tables. No schema changes: saved rows match mobile `/api/v2/sync`.
 */

import db from "@/db";
import { canEditConsultationEvent } from "@/lib/consultation-event-auth";
import {
  type EventFormField,
  buildEventFormData,
  missingRequiredEventFields,
  normalizeEventFormFields,
} from "@/lib/event-form-data";
import {
  type StationDb,
  type StationQueueItem,
  completeSpecialtyAppointment,
  getLatestStationVitals,
  getPharmacyQueue,
  parseAppointmentDepartments,
} from "@/lib/station-flow";
import { safeJSONParse } from "@/lib/utils";
import EventProblems from "@/models/event-problems";
import * as Sentry from "@sentry/tanstackstart-react";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";

export type ConsultationPatient = {
  id: string;
  givenName: string | null;
  surname: string | null;
  dateOfBirth: string | null;
  sex: string | null;
  phone: string | null;
};

export type ConsultationEventForm = {
  id: string;
  name: string;
  description: string | null;
  language: string;
  formFields: EventFormField[];
};

export type ConsultationEvent = {
  id: string;
  formId: string | null;
  eventType: string | null;
  createdAt: string;
  formData: unknown;
  recordedByUserId: string | null;
};

export type ConsultationPrescriptionItem = {
  id: string;
  drugId: string;
  drugName: string | null;
  dosageInstructions: string;
  quantityPrescribed: number;
};

export type ConsultationPrescription = {
  id: string;
  status: string;
  prescribedAt: string;
  notes: string;
  items: ConsultationPrescriptionItem[];
};

export type ConsultationDrug = {
  id: string;
  genericName: string;
  brandName: string | null;
  form: string;
  route: string;
  dosageQuantity: number;
  dosageUnits: string;
};

export type ConsultationWorkspace = {
  appointment: StationQueueItem;
  departmentId: string;
  departmentName: string | null;
  patient: ConsultationPatient;
  visitId: string;
  vitals: Record<string, unknown> | null;
  events: ConsultationEvent[];
  prescriptions: ConsultationPrescription[];
  eventForms: ConsultationEventForm[];
  drugs: ConsultationDrug[];
};

export type SaveConsultationEventInput = {
  clinicId: string;
  departmentId: string;
  appointmentId: string;
  formId: string;
  values: Record<string, unknown>;
  recordedByUserId: string;
};

export type UpdateConsultationEventInput = {
  clinicId: string;
  departmentId: string;
  appointmentId: string;
  eventId: string;
  values: Record<string, unknown>;
  editorUserId: string;
  editorRole: string;
};

export type SaveConsultationPrescriptionItem = {
  drugId: string;
  dosageInstructions: string;
  quantityPrescribed: number;
  notes?: string | null;
};

export type SaveConsultationPrescriptionInput = {
  clinicId: string;
  departmentId: string;
  appointmentId: string;
  providerId: string;
  notes?: string | null;
  items: SaveConsultationPrescriptionItem[];
};

function toIso(value: unknown): string {
  if (value instanceof Date) return value.toISOString();
  return String(value ?? "");
}

function toDateOnly(value: unknown): string | null {
  if (value == null) return null;
  if (value instanceof Date) return value.toISOString().slice(0, 10);
  const raw = String(value);
  return raw.length >= 10 ? raw.slice(0, 10) : raw;
}

function clinicAllowsForm(clinicIds: unknown, clinicId: string): boolean {
  const ids = Array.isArray(clinicIds)
    ? clinicIds.map(String)
    : safeJSONParse<string[]>(clinicIds, []);
  if (!Array.isArray(ids) || ids.length === 0) return true;
  return ids.includes(clinicId);
}

async function loadAppointmentForSpecialty(
  database: StationDb,
  input: { clinicId: string; departmentId: string; appointmentId: string },
) {
  const appointment = await database
    .selectFrom("appointments")
    .selectAll()
    .where("id", "=", input.appointmentId)
    .where("clinic_id", "=", input.clinicId)
    .where("is_deleted", "=", false)
    .executeTakeFirst();

  if (!appointment) {
    throw new Error("Appointment not found");
  }

  const entry = parseAppointmentDepartments(appointment.departments).find(
    (row) => row.id === input.departmentId,
  );
  if (!entry) {
    throw new Error("Appointment is not queued for this specialty");
  }

  return { appointment, entry };
}

export async function listActiveEventForms(
  clinicId: string,
  database: StationDb = db,
): Promise<ConsultationEventForm[]> {
  const rows = await database
    .selectFrom("event_forms")
    .select([
      "id",
      "name",
      "description",
      "language",
      "form_fields",
      "clinic_ids",
    ])
    .where("is_deleted", "=", false)
    .orderBy("name", "asc")
    .execute();

  return rows
    .filter((row) => clinicAllowsForm(row.clinic_ids, clinicId))
    .map((row) => ({
      id: row.id,
      name: row.name ?? "",
      description: row.description,
      language: row.language,
      formFields: normalizeEventFormFields(row.form_fields),
    }));
}

async function listConsultationDrugs(
  database: StationDb,
): Promise<ConsultationDrug[]> {
  const rows = await database
    .selectFrom("drug_catalogue")
    .select([
      "id",
      "generic_name",
      "brand_name",
      "form",
      "route",
      "dosage_quantity",
      "dosage_units",
    ])
    .where("is_deleted", "=", false)
    .where("is_active", "=", true)
    .orderBy("generic_name", "asc")
    .limit(200)
    .execute();

  return rows.map((row) => ({
    id: row.id,
    genericName: row.generic_name,
    brandName: row.brand_name,
    form: row.form,
    route: row.route,
    dosageQuantity: Number(row.dosage_quantity),
    dosageUnits: row.dosage_units,
  }));
}

async function listVisitEvents(
  visitId: string,
  database: StationDb,
): Promise<ConsultationEvent[]> {
  const rows = await database
    .selectFrom("events")
    .select([
      "id",
      "form_id",
      "event_type",
      "form_data",
      "created_at",
      "recorded_by_user_id",
    ])
    .where("visit_id", "=", visitId)
    .where("is_deleted", "=", false)
    .orderBy("created_at", "desc")
    .execute();

  return rows.map((row) => ({
    id: row.id,
    formId: row.form_id,
    eventType: row.event_type,
    createdAt: toIso(row.created_at),
    formData: row.form_data,
    recordedByUserId: row.recorded_by_user_id,
  }));
}

function parseEventFormData(raw: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(raw)) return raw as Array<Record<string, unknown>>;
  return safeJSONParse<Array<Record<string, unknown>>>(raw, []);
}

async function listVisitPrescriptions(
  visitId: string,
  clinicId: string,
  database: StationDb,
): Promise<ConsultationPrescription[]> {
  const rows = await database
    .selectFrom("prescriptions")
    .select(["id", "status", "prescribed_at", "notes"])
    .where("visit_id", "=", visitId)
    .where("pickup_clinic_id", "=", clinicId)
    .where("is_deleted", "=", false)
    .orderBy("prescribed_at", "desc")
    .execute();

  if (rows.length === 0) return [];

  const items = await database
    .selectFrom("prescription_items")
    .leftJoin(
      "drug_catalogue",
      "drug_catalogue.id",
      "prescription_items.drug_id",
    )
    .select([
      "prescription_items.id",
      "prescription_items.prescription_id",
      "prescription_items.drug_id",
      "prescription_items.dosage_instructions",
      "prescription_items.quantity_prescribed",
      "drug_catalogue.generic_name",
    ])
    .where(
      "prescription_items.prescription_id",
      "in",
      rows.map((row) => row.id),
    )
    .where("prescription_items.is_deleted", "=", false)
    .execute();

  const itemsByRx = new Map<string, ConsultationPrescriptionItem[]>();
  for (const item of items) {
    const list = itemsByRx.get(item.prescription_id) ?? [];
    list.push({
      id: item.id,
      drugId: item.drug_id,
      drugName: item.generic_name,
      dosageInstructions: item.dosage_instructions,
      quantityPrescribed: item.quantity_prescribed,
    });
    itemsByRx.set(item.prescription_id, list);
  }

  return rows.map((row) => ({
    id: row.id,
    status: row.status,
    prescribedAt: toIso(row.prescribed_at),
    notes: row.notes ?? "",
    items: itemsByRx.get(row.id) ?? [],
  }));
}

export async function getSpecialtyConsultation(
  input: {
    clinicId: string;
    departmentId: string;
    appointmentId: string;
  },
  database: StationDb = db,
): Promise<ConsultationWorkspace> {
  const { appointment, entry } = await loadAppointmentForSpecialty(
    database,
    input,
  );

  const patient = await database
    .selectFrom("patients")
    .select(["id", "given_name", "surname", "date_of_birth", "sex", "phone"])
    .where("id", "=", appointment.patient_id)
    .where("is_deleted", "=", false)
    .executeTakeFirst();

  if (!patient) {
    throw new Error("Patient not found");
  }

  const visitId = appointment.current_visit_id;
  const vitals = await getLatestStationVitals(
    appointment.patient_id,
    visitId,
    database,
  );

  const [events, prescriptions, eventForms, drugs] = await Promise.all([
    listVisitEvents(visitId, database),
    listVisitPrescriptions(visitId, input.clinicId, database),
    listActiveEventForms(input.clinicId, database),
    listConsultationDrugs(database),
  ]);

  return {
    appointment: {
      appointmentId: appointment.id,
      patientId: appointment.patient_id,
      visitId,
      givenName: patient.given_name,
      surname: patient.surname,
      timestamp: toIso(appointment.timestamp),
      status: appointment.status,
      departmentStatus: entry.status,
      seenAt: entry.seen_at,
      seenBy: entry.seen_by,
      providerId: appointment.provider_id,
      providerName: null,
    },
    departmentId: input.departmentId,
    departmentName: entry.name || null,
    patient: {
      id: patient.id,
      givenName: patient.given_name,
      surname: patient.surname,
      dateOfBirth: toDateOnly(patient.date_of_birth),
      sex: patient.sex,
      phone: patient.phone,
    },
    visitId,
    vitals: vitals
      ? (JSON.parse(JSON.stringify(vitals)) as Record<string, unknown>)
      : null,
    events,
    prescriptions,
    eventForms,
    drugs,
  };
}

export async function saveConsultationEvent(
  input: SaveConsultationEventInput,
  database: StationDb = db,
): Promise<{ eventId: string; visitId: string; formData: unknown }> {
  const { appointment } = await loadAppointmentForSpecialty(database, input);

  const form = await database
    .selectFrom("event_forms")
    .select(["id", "name", "form_fields", "clinic_ids", "is_deleted"])
    .where("id", "=", input.formId)
    .where("is_deleted", "=", false)
    .executeTakeFirst();

  if (!form) {
    throw new Error("Event form not found");
  }
  if (!clinicAllowsForm(form.clinic_ids, input.clinicId)) {
    throw new Error("Event form is not available for this brigade");
  }

  const fields = normalizeEventFormFields(form.form_fields);
  const missing = missingRequiredEventFields(fields, input.values);
  if (missing.length > 0) {
    throw new Error(`Missing required fields: ${missing.join(", ")}`);
  }
  const formData = buildEventFormData(fields, input.values);
  const eventId = uuidV1();

  await database
    .insertInto("events")
    .values({
      id: eventId,
      patient_id: appointment.patient_id,
      visit_id: appointment.current_visit_id,
      form_id: form.id,
      event_type: form.name,
      form_data: sql`${JSON.stringify(formData)}::jsonb`,
      metadata: sql`'{}'::jsonb`,
      recorded_by_user_id: input.recordedByUserId,
      is_deleted: false,
      created_at: sql`now()`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
      server_created_at: sql`now()`,
      deleted_at: null,
    })
    .execute();

  // Same chart projection the online event create/update path uses, so a
  // diagnosis field with addToProblems lands on patient_problems.
  try {
    await EventProblems.reconcile({
      eventId,
      patientId: appointment.patient_id,
      visitId: appointment.current_visit_id,
      formId: form.id,
      formData: formData as Array<Record<string, unknown>>,
      previousFormData: [],
      recordedByUserId: input.recordedByUserId,
    });
  } catch (error) {
    Sentry.captureException(error, {
      level: "error",
      extra: { eventId, formId: form.id },
    });
  }

  return {
    eventId,
    visitId: appointment.current_visit_id,
    formData,
  };
}

export async function updateConsultationEvent(
  input: UpdateConsultationEventInput,
  database: StationDb = db,
): Promise<{ eventId: string; visitId: string; formData: unknown }> {
  const { appointment } = await loadAppointmentForSpecialty(database, input);

  const event = await database
    .selectFrom("events")
    .select([
      "id",
      "patient_id",
      "visit_id",
      "form_id",
      "form_data",
      "recorded_by_user_id",
      "is_deleted",
    ])
    .where("id", "=", input.eventId)
    .where("is_deleted", "=", false)
    .executeTakeFirst();

  if (!event) {
    throw new Error("Event not found");
  }
  if (
    event.patient_id !== appointment.patient_id ||
    event.visit_id !== appointment.current_visit_id
  ) {
    throw new Error("Event does not belong to this consultation");
  }
  if (
    !canEditConsultationEvent({
      role: input.editorRole,
      userId: input.editorUserId,
      recordedByUserId: event.recorded_by_user_id,
    })
  ) {
    throw new Error("Forbidden");
  }
  if (!event.form_id) {
    throw new Error("Event form not found");
  }

  const form = await database
    .selectFrom("event_forms")
    .select(["id", "form_fields", "clinic_ids", "is_deleted"])
    .where("id", "=", event.form_id)
    .where("is_deleted", "=", false)
    .executeTakeFirst();

  if (!form) {
    throw new Error("Event form not found");
  }
  if (!clinicAllowsForm(form.clinic_ids, input.clinicId)) {
    throw new Error("Event form is not available for this brigade");
  }

  const fields = normalizeEventFormFields(form.form_fields);
  const missing = missingRequiredEventFields(fields, input.values);
  if (missing.length > 0) {
    throw new Error(`Missing required fields: ${missing.join(", ")}`);
  }

  const previousFormData = parseEventFormData(event.form_data);
  const formData = buildEventFormData(fields, input.values);

  await database
    .updateTable("events")
    .set({
      form_data: sql`${JSON.stringify(formData)}::jsonb`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
    })
    .where("id", "=", event.id)
    .where("is_deleted", "=", false)
    .execute();

  try {
    await EventProblems.reconcile({
      eventId: event.id,
      patientId: appointment.patient_id,
      visitId: appointment.current_visit_id,
      formId: form.id,
      formData: formData as Array<Record<string, unknown>>,
      previousFormData,
      recordedByUserId: input.editorUserId,
    });
  } catch (error) {
    Sentry.captureException(error, {
      level: "error",
      extra: { eventId: event.id, formId: form.id },
    });
  }

  return {
    eventId: event.id,
    visitId: appointment.current_visit_id,
    formData,
  };
}

export async function saveConsultationPrescription(
  input: SaveConsultationPrescriptionInput,
  database: StationDb = db,
): Promise<{ prescriptionId: string }> {
  if (input.items.length === 0) {
    throw new Error("Add at least one medication");
  }

  const { appointment } = await loadAppointmentForSpecialty(database, input);
  const prescriptionId = uuidV1();

  await database.transaction().execute(async (trx) => {
    await trx
      .insertInto("prescriptions")
      .values({
        id: prescriptionId,
        patient_id: appointment.patient_id,
        provider_id: input.providerId,
        filled_by: null,
        pickup_clinic_id: input.clinicId,
        visit_id: appointment.current_visit_id,
        priority: "normal",
        expiration_date: null,
        prescribed_at: sql`now()`,
        filled_at: null,
        status: "pending",
        items: sql`'[]'::jsonb`,
        notes: input.notes ?? "",
        metadata: sql`'{}'::jsonb`,
        is_deleted: false,
        created_at: sql`now()`,
        updated_at: sql`now()`,
        last_modified: sql`now()`,
        server_created_at: sql`now()`,
        deleted_at: null,
      })
      .execute();

    await trx
      .insertInto("prescription_items")
      .values(
        input.items.map((item) => ({
          id: uuidV1(),
          prescription_id: prescriptionId,
          patient_id: appointment.patient_id,
          drug_id: item.drugId,
          clinic_id: input.clinicId,
          dosage_instructions: item.dosageInstructions,
          quantity_prescribed: item.quantityPrescribed,
          quantity_dispensed: 0,
          refills_authorized: 0,
          refills_used: 0,
          item_status: "active",
          notes: item.notes ?? null,
          is_deleted: false,
        })),
      )
      .execute();
  });

  return { prescriptionId };
}

export async function completeConsultationSpecialty(
  input: {
    appointmentId: string;
    clinicId: string;
    departmentId: string;
    seenByUserId: string;
  },
  database: StationDb = db,
) {
  return completeSpecialtyAppointment(input, database);
}

export { getPharmacyQueue };
