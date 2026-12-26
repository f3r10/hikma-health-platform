import { afterEach, describe, expect, it } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import {
  completeSpecialtyAppointment,
  getSpecialtyQueue,
  getStationHub,
  listRemainingVisitAreas,
  recordStationVitals,
  sendPatientToSpecialties,
} from "@/lib/station-flow";
import { removeClinicDepartment } from "@/lib/clinic-departments";

const created = {
  appointments: [] as string[],
  vitals: [] as string[],
  visits: [] as string[],
  prescriptions: [] as string[],
  departments: [] as string[],
  patients: [] as string[],
  users: [] as string[],
  clinics: [] as string[],
};

afterEach(async () => {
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
  if (created.prescriptions.length) {
    await testDb
      .deleteFrom("prescriptions")
      .where("id", "in", created.prescriptions)
      .execute();
  }
  if (created.visits.length) {
    await testDb.deleteFrom("visits").where("id", "in", created.visits).execute();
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
  created.appointments = [];
  created.vitals = [];
  created.visits = [];
  created.prescriptions = [];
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

async function insertUser(clinicId: string) {
  const id = uuidV1();
  created.users.push(id);
  await testDb
    .insertInto("users")
    .values({
      id,
      name: "Station Tester",
      role: "admin",
      email: `station-${id}@example.com`,
      hashed_password: "not-a-real-hash",
      instance_url: null,
      clinic_id: clinicId,
      is_deleted: false,
    })
    .execute();
  return id;
}

async function insertPatient(givenName: string) {
  const id = uuidV1();
  created.patients.push(id);
  await testDb
    .insertInto("patients")
    .values({
      id,
      given_name: givenName,
      surname: "Synthetic",
      date_of_birth: sql`'1991-02-02'::date`,
      sex: "female",
      is_deleted: false,
      metadata: sql`'{}'::jsonb`,
    })
    .execute();
  return id;
}

async function insertDepartment(
  clinicId: string,
  input: {
    name: string;
    code: string;
    can_dispense_medications?: boolean;
  },
) {
  const id = uuidV1();
  created.departments.push(id);
  await testDb
    .insertInto("clinic_departments")
    .values({
      id,
      clinic_id: clinicId,
      name: input.name,
      code: input.code,
      description: null,
      status: "active",
      can_dispense_medications: input.can_dispense_medications ?? false,
      can_perform_labs: false,
      can_perform_imaging: false,
      additional_capabilities: sql`'[]'::jsonb`,
      metadata: sql`'{}'::jsonb`,
      is_deleted: false,
    })
    .execute();
  return id;
}

async function insertPrescription(
  patientId: string,
  clinicId: string,
  userId: string,
  visitId: string | null = null,
) {
  const id = uuidV1();
  created.prescriptions.push(id);
  await testDb
    .insertInto("prescriptions")
    .values({
      id,
      patient_id: patientId,
      provider_id: userId,
      filled_by: null,
      pickup_clinic_id: clinicId,
      visit_id: visitId,
      priority: "normal",
      expiration_date: null,
      prescribed_at: sql`now()`,
      filled_at: null,
      status: "pending",
      items: sql`'[]'::jsonb`,
      notes: "synthetic",
      metadata: sql`'{}'::jsonb`,
      is_deleted: false,
    })
    .execute();
  return id;
}

async function recordVisitVitals(
  clinicId: string,
  patientId: string,
  userId: string,
) {
  const vitals = await recordStationVitals(
    {
      clinicId,
      patientId,
      providerId: userId,
      providerName: "Station Tester",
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
  return vitals.visitId;
}

describe("brigade station flow", () => {
  it("builds dynamic hub cards and waiting counts, including department add/remove and no ENF/FAR duplicates", async () => {
    const clinicId = await insertClinic("Station Hub Brigade");
    const userId = await insertUser(clinicId);
    const patientId = await insertPatient("Hub");
    await insertDepartment(clinicId, {
      name: "Enfermería / triaje",
      code: "ENF",
    });
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const nutId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });
    await insertDepartment(clinicId, {
      name: "Farmacia",
      code: "FAR",
      can_dispense_medications: true,
    });
    await insertPrescription(patientId, clinicId, userId);
    const visitId = await recordVisitVitals(clinicId, patientId, userId);

    const sent = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId],
        userId,
        providerName: "Station Tester",
        visitId,
      },
      testDb,
    );
    created.appointments.push(...sent.createdAppointmentIds);
    created.visits.push(sent.visitId);

    const hub = await getStationHub(clinicId, testDb);
    expect(hub.cards.map((card) => card.kind)).toEqual([
      "triage",
      "specialty",
      "specialty",
      "pharmacy",
    ]);
    expect(hub.cards.filter((card) => card.name === "Enfermería / triaje")).toHaveLength(
      0,
    );
    expect(hub.cards.filter((card) => card.kind === "pharmacy")).toHaveLength(1);
    expect(hub.cards.find((card) => card.departmentId === medId)?.waitingCount).toBe(
      1,
    );
    expect(hub.cards.find((card) => card.departmentId === nutId)?.waitingCount).toBe(
      0,
    );
    expect(hub.cards.find((card) => card.kind === "pharmacy")?.waitingCount).toBe(1);

    const odoId = await insertDepartment(clinicId, {
      name: "Odontología",
      code: "ODO",
    });
    const afterAdd = await getStationHub(clinicId, testDb);
    expect(afterAdd.cards.some((card) => card.departmentId === odoId)).toBe(true);

    await removeClinicDepartment(testDb, {
      clinicId,
      departmentId: nutId,
    });
    const afterRemove = await getStationHub(clinicId, testDb);
    expect(afterRemove.cards.some((card) => card.departmentId === nutId)).toBe(
      false,
    );
    expect(afterRemove.cards.some((card) => card.departmentId === odoId)).toBe(
      true,
    );
  });

  it("creates one walk-in appointment per specialty sharing current_visit_id and skips duplicate pending rows", async () => {
    const clinicId = await insertClinic("Station Triage Brigade");
    const userId = await insertUser(clinicId);
    const patientId = await insertPatient("Triage");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const psiId = await insertDepartment(clinicId, {
      name: "Psicología",
      code: "PSI",
    });

    const visitId = await recordVisitVitals(clinicId, patientId, userId);
    const first = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId, psiId],
        userId,
        providerName: "Station Tester",
        visitId,
      },
      testDb,
    );
    created.appointments.push(...first.createdAppointmentIds);
    created.visits.push(first.visitId);

    expect(first.createdAppointmentIds).toHaveLength(2);

    const rows = await testDb
      .selectFrom("appointments")
      .selectAll()
      .where("id", "in", first.createdAppointmentIds)
      .execute();

    expect(rows).toHaveLength(2);
    expect(new Set(rows.map((row) => row.current_visit_id))).toEqual(
      new Set([first.visitId]),
    );
    for (const row of rows) {
      expect(row.is_walk_in).toBe(true);
      expect(row.status).toBe("checked_in");
      expect(row.clinic_id).toBe(clinicId);
      expect(row.patient_id).toBe(patientId);
      const departments = row.departments as Array<{
        id: string;
        name: string;
        status: string;
        seen_at: string | null;
        seen_by: string | null;
      }>;
      expect(departments).toHaveLength(1);
      expect(departments[0]?.status).toBe("pending");
      expect(departments[0]?.seen_at).toBeNull();
      expect(departments[0]?.seen_by).toBeNull();
    }
    expect(
      rows
        .map((row) => (row.departments as Array<{ id: string }>)[0]?.id)
        .sort(),
    ).toEqual([medId, psiId].sort());

    const vitals = await recordStationVitals(
      {
        clinicId,
        patientId,
        visitId: first.visitId,
        providerId: userId,
        providerName: "Station Tester",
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
    expect(vitals.visitId).toBe(first.visitId);

    const second = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId, psiId],
        userId,
        providerName: "Station Tester",
        visitId: first.visitId,
      },
      testDb,
    );
    expect(second.createdAppointmentIds).toHaveLength(0);
    expect(second.reusedAppointmentIds.sort()).toEqual(
      first.createdAppointmentIds.sort(),
    );

    const afterDuplicate = await testDb
      .selectFrom("appointments")
      .select("id")
      .where("patient_id", "=", patientId)
      .where("is_deleted", "=", false)
      .execute();
    expect(afterDuplicate).toHaveLength(2);
  });

  it("filters a specialty queue and completes that specialty independently", async () => {
    const clinicId = await insertClinic("Station Doctor Brigade");
    const userId = await insertUser(clinicId);
    const patientId = await insertPatient("Doctor");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const psiId = await insertDepartment(clinicId, {
      name: "Psicología",
      code: "PSI",
    });

    const visitId = await recordVisitVitals(clinicId, patientId, userId);
    const sent = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId, psiId],
        userId,
        providerName: "Station Tester",
        visitId,
      },
      testDb,
    );
    created.appointments.push(...sent.createdAppointmentIds);
    created.visits.push(sent.visitId);

    const medQueue = await getSpecialtyQueue(clinicId, medId, testDb);
    const psiQueue = await getSpecialtyQueue(clinicId, psiId, testDb);
    expect(medQueue.waiting).toHaveLength(1);
    expect(psiQueue.waiting).toHaveLength(1);
    expect(medQueue.attended).toHaveLength(0);

    const medAppointmentId = medQueue.waiting[0]?.appointmentId ?? "";
    const completed = await completeSpecialtyAppointment(
      {
        appointmentId: medAppointmentId,
        clinicId,
        departmentId: medId,
        seenByUserId: userId,
      },
      testDb,
    );
    expect(completed.status).toBe("completed");
    expect(completed.departmentStatus).toBe("completed");
    expect(completed.seenBy).toBe(userId);
    expect(completed.seenAt).toBeTruthy();
    expect(completed.remainingAreas).toEqual([
      {
        kind: "specialty",
        departmentId: psiId,
        name: "Psicología",
      },
    ]);

    const medAfter = await getSpecialtyQueue(clinicId, medId, testDb);
    const psiAfter = await getSpecialtyQueue(clinicId, psiId, testDb);
    expect(medAfter.waiting).toHaveLength(0);
    expect(medAfter.attended).toHaveLength(1);
    expect(psiAfter.waiting).toHaveLength(1);
    expect(psiAfter.attended).toHaveLength(0);

    const psiRow = await testDb
      .selectFrom("appointments")
      .select(["status", "departments"])
      .where("id", "=", psiAfter.waiting[0]?.appointmentId ?? "")
      .executeTakeFirstOrThrow();
    expect(psiRow.status).toBe("checked_in");
    const psiDepartments = psiRow.departments as Array<{ status: string }>;
    expect(psiDepartments[0]?.status).toBe("pending");
  });

  it("returns remaining specialties and pharmacy after mark-done, or an empty list when nothing remains", async () => {
    const clinicId = await insertClinic("Station Handoff Brigade");
    const userId = await insertUser(clinicId);
    const patientId = await insertPatient("Handoff");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const nutritionId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });

    const visitId = await recordVisitVitals(clinicId, patientId, userId);
    const sent = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId, nutritionId],
        userId,
        providerName: "Station Tester",
        visitId,
      },
      testDb,
    );
    created.appointments.push(...sent.createdAppointmentIds);
    created.visits.push(sent.visitId);
    await insertPrescription(patientId, clinicId, userId, sent.visitId);

    const medQueue = await getSpecialtyQueue(clinicId, medId, testDb);
    const medAppointmentId = medQueue.waiting[0]?.appointmentId ?? "";
    const completed = await completeSpecialtyAppointment(
      {
        appointmentId: medAppointmentId,
        clinicId,
        departmentId: medId,
        seenByUserId: userId,
      },
      testDb,
    );

    expect(completed.remainingAreas).toEqual([
      {
        kind: "specialty",
        departmentId: nutritionId,
        name: "Nutrición",
      },
      {
        kind: "pharmacy",
        departmentId: null,
        name: "",
      },
    ]);

    const remaining = await listRemainingVisitAreas(
      {
        clinicId,
        visitId: sent.visitId,
        completedAppointmentId: medAppointmentId,
      },
      testDb,
    );
    expect(remaining).toEqual(completed.remainingAreas);

    const soloPatientId = await insertPatient("Solo");
    const soloVisitId = await recordVisitVitals(clinicId, soloPatientId, userId);
    const solo = await sendPatientToSpecialties(
      {
        clinicId,
        patientId: soloPatientId,
        departmentIds: [medId],
        userId,
        providerName: "Station Tester",
        visitId: soloVisitId,
      },
      testDb,
    );
    created.appointments.push(...solo.createdAppointmentIds);
    created.visits.push(solo.visitId);

    const soloQueue = await getSpecialtyQueue(clinicId, medId, testDb);
    const soloAppointmentId =
      soloQueue.waiting.find((item) => item.patientId === soloPatientId)
        ?.appointmentId ?? "";
    const soloCompleted = await completeSpecialtyAppointment(
      {
        appointmentId: soloAppointmentId,
        clinicId,
        departmentId: medId,
        seenByUserId: userId,
      },
      testDb,
    );
    expect(soloCompleted.remainingAreas).toEqual([]);
  });
});
