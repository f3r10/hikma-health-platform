import { afterEach, describe, expect, it } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import {
  getPharmacyQueue,
  recordStationVitals,
  sendPatientToSpecialties,
} from "@/lib/station-flow";
import {
  completeConsultationSpecialty,
  getSpecialtyConsultation,
  listActiveEventForms,
  saveConsultationEvent,
  saveConsultationPrescription,
  updateConsultationEvent,
} from "@/lib/station-consultation";

const created = {
  events: [] as string[],
  forms: [] as string[],
  items: [] as string[],
  prescriptions: [] as string[],
  appointments: [] as string[],
  vitals: [] as string[],
  visits: [] as string[],
  drugs: [] as string[],
  departments: [] as string[],
  patients: [] as string[],
  users: [] as string[],
  clinics: [] as string[],
};

afterEach(async () => {
  if (created.items.length) {
    await testDb
      .deleteFrom("prescription_items")
      .where("id", "in", created.items)
      .execute();
  }
  if (created.prescriptions.length) {
    await testDb
      .deleteFrom("prescription_items")
      .where("prescription_id", "in", created.prescriptions)
      .execute();
    await testDb
      .deleteFrom("prescriptions")
      .where("id", "in", created.prescriptions)
      .execute();
  }
  if (created.events.length) {
    await testDb.deleteFrom("events").where("id", "in", created.events).execute();
  }
  if (created.forms.length) {
    await testDb
      .deleteFrom("event_forms")
      .where("id", "in", created.forms)
      .execute();
  }
  if (created.appointments.length) {
    await testDb
      .deleteFrom("appointments")
      .where("id", "in", created.appointments)
      .execute();
  }
  if (created.vitals.length) {
    await testDb
      .deleteFrom("patient_vitals")
      .where("id", "in", created.vitals)
      .execute();
  }
  if (created.visits.length) {
    await testDb.deleteFrom("visits").where("id", "in", created.visits).execute();
  }
  if (created.drugs.length) {
    await testDb
      .deleteFrom("drug_catalogue")
      .where("id", "in", created.drugs)
      .execute();
  }
  if (created.clinics.length) {
    await testDb
      .deleteFrom("clinic_departments")
      .where("clinic_id", "in", created.clinics)
      .execute();
  }
  if (created.patients.length) {
    await testDb
      .deleteFrom("patients")
      .where("id", "in", created.patients)
      .execute();
  }
  if (created.users.length) {
    await testDb.deleteFrom("users").where("id", "in", created.users).execute();
  }
  if (created.clinics.length) {
    await testDb
      .deleteFrom("clinics")
      .where("id", "in", created.clinics)
      .execute();
  }

  created.events = [];
  created.forms = [];
  created.items = [];
  created.prescriptions = [];
  created.appointments = [];
  created.vitals = [];
  created.visits = [];
  created.drugs = [];
  created.departments = [];
  created.patients = [];
  created.users = [];
  created.clinics = [];
});

async function insertClinic(name: string) {
  const id = uuidV1();
  created.clinics.push(id);
  await testDb
    .insertInto("clinics")
    .values({
      id,
      name,
      is_deleted: false,
      is_archived: false,
    })
    .execute();
  return id;
}

async function insertUser(clinicId: string, role: "admin" | "provider") {
  const id = uuidV1();
  created.users.push(id);
  await testDb
    .insertInto("users")
    .values({
      id,
      name: "Consult Tester",
      role,
      email: `consult-${id}@example.test`,
      hashed_password: "not-a-real-hash",
      instance_url: null,
      clinic_id: clinicId,
      is_deleted: false,
    })
    .execute();
  return id;
}

async function insertPatient() {
  const id = uuidV1();
  created.patients.push(id);
  await testDb
    .insertInto("patients")
    .values({
      id,
      given_name: "Consulta",
      surname: "Sintetica",
      date_of_birth: sql`'1990-01-15'::date`,
      sex: "female",
      is_deleted: false,
      metadata: sql`'{}'::jsonb`,
    })
    .execute();
  return id;
}

async function insertDepartment(clinicId: string) {
  const id = uuidV1();
  created.departments.push(id);
  await testDb
    .insertInto("clinic_departments")
    .values({
      id,
      clinic_id: clinicId,
      name: "Atención médica",
      code: "MED",
      description: null,
      status: "active",
      can_dispense_medications: false,
      can_perform_labs: false,
      can_perform_imaging: false,
      additional_capabilities: sql`'[]'::jsonb`,
      metadata: sql`'{}'::jsonb`,
      is_deleted: false,
    })
    .execute();
  return id;
}

async function insertEventForm(
  name: string,
  deleted = false,
  addToProblems = false,
) {
  const id = uuidV1();
  created.forms.push(id);
  await testDb
    .insertInto("event_forms")
    .values({
      id,
      name,
      description: "Synthetic consult form",
      language: "es",
      is_editable: true,
      is_snapshot_form: false,
      form_fields: sql`${JSON.stringify([
        {
          id: "dx",
          name: "Diagnóstico",
          fieldType: "diagnosis",
          inputType: "select",
          required: true,
          addToProblems,
        },
        {
          id: "notes",
          name: "Motivo",
          fieldType: "free-text",
          inputType: "text",
          length: "long",
        },
        {
          id: "weight",
          name: "Peso",
          fieldType: "free-text",
          inputType: "number",
        },
        {
          id: "plan",
          name: "Plan",
          fieldType: "options",
          inputType: "select",
          options: [{ label: "Control", value: "control" }],
        },
        {
          id: "onset",
          name: "Inicio",
          fieldType: "date",
          inputType: "date",
        },
      ])}::jsonb`,
      metadata: sql`'{}'::jsonb`,
      clinic_ids: sql`'[]'::jsonb`,
      is_deleted: deleted,
    })
    .execute();
  return id;
}

async function insertDrug() {
  const id = uuidV1();
  created.drugs.push(id);
  await testDb
    .insertInto("drug_catalogue")
    .values({
      id,
      generic_name: "Paracetamol sintético",
      brand_name: null,
      form: "tablet",
      route: "oral",
      dosage_quantity: 500,
      dosage_units: "mg",
      sale_price: 0,
      is_active: true,
      is_deleted: false,
      metadata: sql`'{}'::jsonb`,
    })
    .execute();
  return id;
}

async function seedVisit() {
  const clinicId = await insertClinic("Consult Brigade");
  const userId = await insertUser(clinicId, "provider");
  const patientId = await insertPatient();
  const departmentId = await insertDepartment(clinicId);
  const vitals = await recordStationVitals(
    {
      clinicId,
      patientId,
      providerId: userId,
      providerName: "Consult Tester",
      vitals: {
        systolic_bp: 118,
        diastolic_bp: 76,
        heart_rate: 72,
        temperature_celsius: 36.6,
        oxygen_saturation: 98,
        respiratory_rate: 16,
        weight_kg: 70,
        height_cm: 165,
      },
    },
    testDb,
  );
  created.vitals.push(vitals.vitalId);
  created.visits.push(vitals.visitId);

  const sent = await sendPatientToSpecialties(
    {
      clinicId,
      patientId,
      departmentIds: [departmentId],
      userId,
      providerName: "Consult Tester",
      visitId: vitals.visitId,
    },
    testDb,
  );
  created.appointments.push(...sent.createdAppointmentIds);
  created.visits.push(sent.visitId);

  return {
    clinicId,
    userId,
    patientId,
    departmentId,
    appointmentId: sent.createdAppointmentIds[0]!,
    visitId: sent.visitId,
  };
}

describe("specialty consultation workspace", () => {
  it("loads today's vitals and active event forms for a queued patient", async () => {
    const seed = await seedVisit();
    const activeFormId = await insertEventForm("Consulta PRAS — Medicina General");
    await insertEventForm("Formulario eliminado", true);

    const workspace = await getSpecialtyConsultation(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
      },
      testDb,
    );

    expect(workspace.visitId).toBe(seed.visitId);
    expect(workspace.patient.givenName).toBe("Consulta");
    expect(workspace.vitals?.systolic_bp).toBe(118);
    expect(workspace.vitals?.heart_rate).toBe(72);
    expect(workspace.eventForms.map((form) => form.id)).toContain(activeFormId);
    expect(
      workspace.eventForms.some((form) => form.name === "Formulario eliminado"),
    ).toBe(false);

    const listed = await listActiveEventForms(seed.clinicId, testDb);
    expect(listed.some((form) => form.id === activeFormId)).toBe(true);
  });

  it("saves a filled event form as a standard events row linked to patient and visit", async () => {
    const seed = await seedVisit();
    const formId = await insertEventForm("Consulta PRAS — Medicina General");

    const saved = await saveConsultationEvent(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
        formId,
        recordedByUserId: seed.userId,
        values: {
          dx: [{ code: "BA00", desc: "Hipertensión esencial" }],
          notes: "Cefalea de dos días",
          weight: 64,
          plan: "control",
          onset: "2026-12-25",
        },
      },
      testDb,
    );
    created.events.push(saved.eventId);

    const row = await testDb
      .selectFrom("events")
      .selectAll()
      .where("id", "=", saved.eventId)
      .executeTakeFirstOrThrow();

    expect(row.patient_id).toBe(seed.patientId);
    expect(row.visit_id).toBe(seed.visitId);
    expect(row.form_id).toBe(formId);
    expect(row.event_type).toBe("Consulta PRAS — Medicina General");
    expect(row.recorded_by_user_id).toBe(seed.userId);

    const formData = Array.isArray(row.form_data)
      ? row.form_data
      : JSON.parse(String(row.form_data));
    expect(formData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldId: "dx",
          fieldType: "diagnosis",
          inputType: "input-group",
          value: [{ code: "BA00", desc: "Hipertensión esencial" }],
        }),
        expect.objectContaining({
          fieldId: "notes",
          value: "Cefalea de dos días",
        }),
        expect.objectContaining({ fieldId: "weight", value: 64 }),
        expect.objectContaining({ fieldId: "plan", value: "control" }),
      ]),
    );

    const workspace = await getSpecialtyConsultation(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
      },
      testDb,
    );
    expect(workspace.events.map((event) => event.id)).toContain(saved.eventId);
  });

  it("records an addToProblems diagnosis on the patient chart when saving from consultation", async () => {
    const seed = await seedVisit();
    const formId = await insertEventForm(
      "Consulta con problemas",
      false,
      true,
    );

    const saved = await saveConsultationEvent(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
        formId,
        recordedByUserId: seed.userId,
        values: {
          dx: [{ code: "BA00", desc: "Essential hypertension" }],
          notes: "Cefalea de dos días",
          weight: 64,
          plan: "control",
          onset: "2026-12-25",
        },
      },
      testDb,
    );
    created.events.push(saved.eventId);

    const row = await testDb
      .selectFrom("events")
      .selectAll()
      .where("id", "=", saved.eventId)
      .executeTakeFirstOrThrow();

    expect(row.patient_id).toBe(seed.patientId);
    expect(row.visit_id).toBe(seed.visitId);
    expect(row.form_id).toBe(formId);

    const formData = Array.isArray(row.form_data)
      ? row.form_data
      : JSON.parse(String(row.form_data));
    expect(formData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldId: "dx",
          fieldType: "diagnosis",
          inputType: "input-group",
          value: [{ code: "BA00", desc: "Essential hypertension" }],
        }),
      ]),
    );

    const problems = await testDb
      .selectFrom("patient_problems")
      .selectAll()
      .where("patient_id", "=", seed.patientId)
      .where("is_deleted", "=", false)
      .execute();

    expect(problems).toHaveLength(1);
    expect(problems[0]?.problem_code).toBe("BA00");
    expect(problems[0]?.problem_label).toBe("Essential hypertension");
    expect(problems[0]?.problem_code_system).toBe("icd11");
    expect(problems[0]?.visit_id).toBe(seed.visitId);
  });

  it("creates a pending prescription for the active brigade that appears in pharmacy", async () => {
    const seed = await seedVisit();
    const drugId = await insertDrug();

    const saved = await saveConsultationPrescription(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
        providerId: seed.userId,
        notes: "synthetic",
        items: [
          {
            drugId,
            dosageInstructions: "1 tableta cada 8 horas",
            quantityPrescribed: 9,
          },
        ],
      },
      testDb,
    );
    created.prescriptions.push(saved.prescriptionId);

    const row = await testDb
      .selectFrom("prescriptions")
      .selectAll()
      .where("id", "=", saved.prescriptionId)
      .executeTakeFirstOrThrow();

    expect(row.patient_id).toBe(seed.patientId);
    expect(row.provider_id).toBe(seed.userId);
    expect(row.pickup_clinic_id).toBe(seed.clinicId);
    expect(row.visit_id).toBe(seed.visitId);
    expect(row.status).toBe("pending");

    const items = await testDb
      .selectFrom("prescription_items")
      .selectAll()
      .where("prescription_id", "=", saved.prescriptionId)
      .execute();
    expect(items).toHaveLength(1);
    expect(items[0]?.drug_id).toBe(drugId);
    created.items.push(...items.map((item) => item.id));

    const pharmacy = await getPharmacyQueue(seed.clinicId, testDb);
    expect(pharmacy.map((item) => item.prescriptionId)).toContain(
      saved.prescriptionId,
    );
  });

  it("lets the authoring provider edit a completed consultation event in place and reconcile problems", async () => {
    const seed = await seedVisit();
    const formId = await insertEventForm("Consulta editable", false, true);
    const saved = await saveConsultationEvent(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
        formId,
        recordedByUserId: seed.userId,
        values: {
          dx: [{ code: "BA00", desc: "Essential hypertension" }],
          notes: "Cefalea de dos días",
          weight: 64,
          plan: "control",
          onset: "2026-12-25",
        },
      },
      testDb,
    );
    created.events.push(saved.eventId);

    await completeConsultationSpecialty(
      {
        appointmentId: seed.appointmentId,
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        seenByUserId: seed.userId,
      },
      testDb,
    );

    const workspace = await getSpecialtyConsultation(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
      },
      testDb,
    );
    expect(workspace.appointment.departmentStatus).toBe("completed");
    expect(workspace.events).toHaveLength(1);

    await updateConsultationEvent(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
        eventId: saved.eventId,
        editorUserId: seed.userId,
        editorRole: "provider",
        values: {
          dx: [{ code: "BA00.1", desc: "Isolated diastolic hypertension" }],
          notes: "Cefalea controlada",
          weight: 64,
          plan: "control",
          onset: "2026-12-25",
        },
      },
      testDb,
    );

    const events = await testDb
      .selectFrom("events")
      .selectAll()
      .where("visit_id", "=", seed.visitId)
      .where("is_deleted", "=", false)
      .execute();
    expect(events).toHaveLength(1);
    expect(events[0]?.id).toBe(saved.eventId);
    expect(events[0]?.recorded_by_user_id).toBe(seed.userId);

    const formData = Array.isArray(events[0]?.form_data)
      ? events[0].form_data
      : JSON.parse(String(events[0]?.form_data));
    expect(formData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldId: "dx",
          value: [{ code: "BA00.1", desc: "Isolated diastolic hypertension" }],
        }),
        expect.objectContaining({
          fieldId: "notes",
          value: "Cefalea controlada",
        }),
      ]),
    );

    const problems = await testDb
      .selectFrom("patient_problems")
      .selectAll()
      .where("patient_id", "=", seed.patientId)
      .where("is_deleted", "=", false)
      .execute();
    expect(problems).toHaveLength(1);
    expect(problems[0]?.problem_code).toBe("BA00.1");
    expect(problems[0]?.problem_label).toBe("Isolated diastolic hypertension");
  });

  it("rejects a non-author provider editing another medic's consultation event", async () => {
    const seed = await seedVisit();
    const otherProviderId = await insertUser(seed.clinicId, "provider");
    const formId = await insertEventForm("Consulta ajena", false, true);
    const saved = await saveConsultationEvent(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
        formId,
        recordedByUserId: seed.userId,
        values: {
          dx: [{ code: "BA00", desc: "Essential hypertension" }],
          notes: "Cefalea de dos días",
          weight: 64,
          plan: "control",
          onset: "2026-12-25",
        },
      },
      testDb,
    );
    created.events.push(saved.eventId);

    await expect(
      updateConsultationEvent(
        {
          clinicId: seed.clinicId,
          departmentId: seed.departmentId,
          appointmentId: seed.appointmentId,
          eventId: saved.eventId,
          editorUserId: otherProviderId,
          editorRole: "provider",
          values: {
            dx: [{ code: "BA00", desc: "Essential hypertension" }],
            notes: "Intento no autorizado",
            weight: 64,
            plan: "control",
            onset: "2026-12-25",
          },
        },
        testDb,
      ),
    ).rejects.toThrow(/Forbidden/);

    const row = await testDb
      .selectFrom("events")
      .select(["form_data"])
      .where("id", "=", saved.eventId)
      .executeTakeFirstOrThrow();
    const formData = Array.isArray(row.form_data)
      ? row.form_data
      : JSON.parse(String(row.form_data));
    expect(formData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldId: "notes",
          value: "Cefalea de dos días",
        }),
      ]),
    );
  });

  it("lets an admin edit any saved consultation event, including legacy rows with no author", async () => {
    const seed = await seedVisit();
    const adminId = await insertUser(seed.clinicId, "admin");
    const formId = await insertEventForm("Consulta legado", false, true);
    const eventId = uuidV1();
    created.events.push(eventId);
    await testDb
      .insertInto("events")
      .values({
        id: eventId,
        patient_id: seed.patientId,
        visit_id: seed.visitId,
        form_id: formId,
        event_type: "Consulta legado",
        form_data: sql`${JSON.stringify([
          {
            fieldId: "dx",
            fieldType: "diagnosis",
            inputType: "input-group",
            name: "Diagnóstico",
            value: [{ code: "BA00", desc: "Essential hypertension" }],
          },
          {
            fieldId: "notes",
            fieldType: "free-text",
            inputType: "text",
            name: "Motivo",
            value: "Evento sin autor",
          },
        ])}::jsonb`,
        metadata: sql`'{}'::jsonb`,
        recorded_by_user_id: null,
        is_deleted: false,
      })
      .execute();

    await updateConsultationEvent(
      {
        clinicId: seed.clinicId,
        departmentId: seed.departmentId,
        appointmentId: seed.appointmentId,
        eventId,
        editorUserId: adminId,
        editorRole: "admin",
        values: {
          dx: [{ code: "BA00", desc: "Essential hypertension" }],
          notes: "Editado por admin",
          weight: 64,
          plan: "control",
          onset: "2026-12-25",
        },
      },
      testDb,
    );

    const row = await testDb
      .selectFrom("events")
      .selectAll()
      .where("id", "=", eventId)
      .executeTakeFirstOrThrow();
    const formData = Array.isArray(row.form_data)
      ? row.form_data
      : JSON.parse(String(row.form_data));
    expect(formData).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          fieldId: "notes",
          value: "Editado por admin",
        }),
      ]),
    );
  });
});
