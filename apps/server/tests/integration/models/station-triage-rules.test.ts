import { afterEach, describe, expect, it } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import {
  recordStationVitals,
  sendPatientToSpecialties,
} from "@/lib/station-flow";
import { getTriageSpecialtyLoads } from "@/lib/station-crowding-load";
import {
  TRIAGE_UNSTAFFED_SPECIALTY_ERROR,
  TRIAGE_VITALS_REQUIRED_ERROR,
} from "@/lib/station-triage-rules";
import { ASSIGNED_USER_IDS_METADATA_KEY } from "@/lib/user-area-assignment";

const completeVitals = {
  systolic_bp: 118,
  diastolic_bp: 76,
  heart_rate: 72,
  temperature_celsius: 36.6,
  oxygen_saturation: 98,
  respiratory_rate: 16,
  weight_kg: 70,
  height_cm: 165,
};

const created = {
  appointments: [] as string[],
  vitals: [] as string[],
  visits: [] as string[],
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

async function insertUser(clinicId: string, name: string) {
  const id = uuidV1();
  created.users.push(id);
  await testDb
    .insertInto("users")
    .values({
      id,
      name,
      role: "provider",
      email: `triage-rules-${id}@example.com`,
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
  input: { name: string; code: string; metadata?: Record<string, unknown> },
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
      can_dispense_medications: false,
      can_perform_labs: false,
      can_perform_imaging: false,
      additional_capabilities: sql`'[]'::jsonb`,
      metadata: sql`${JSON.stringify(input.metadata ?? {})}::jsonb`,
      is_deleted: false,
    })
    .execute();
  return id;
}

async function countVisitVitals(visitId: string) {
  const row = await testDb
    .selectFrom("patient_vitals")
    .select(testDb.fn.countAll().as("count"))
    .where("visit_id", "=", visitId)
    .where("is_deleted", "=", false)
    .executeTakeFirst();
  return Number(row?.count ?? 0);
}

describe("triage routing rules", () => {
  it("rejects specialty routing when no vitals are supplied and none exist today", async () => {
    const clinicId = await insertClinic("Triage Vitals Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const patientId = await insertPatient("NoVitals");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });

    await expect(
      sendPatientToSpecialties(
        {
          clinicId,
          patientId,
          departmentIds: [medId],
          userId: nurseId,
          providerName: "Synthetic Nurse",
        },
        testDb,
      ),
    ).rejects.toThrow(TRIAGE_VITALS_REQUIRED_ERROR);

    await expect(
      recordStationVitals(
        {
          clinicId,
          patientId,
          providerId: nurseId,
          providerName: "Synthetic Nurse",
          vitals: {},
        },
        testDb,
      ),
    ).rejects.toThrow(TRIAGE_VITALS_REQUIRED_ERROR);

    const appointments = await testDb
      .selectFrom("appointments")
      .select("id")
      .where("patient_id", "=", patientId)
      .where("is_deleted", "=", false)
      .execute();
    expect(appointments).toHaveLength(0);

    const visits = await testDb
      .selectFrom("visits")
      .select("id")
      .where("patient_id", "=", patientId)
      .where("is_deleted", "=", false)
      .execute();
    created.visits.push(...visits.map((row) => row.id));
  });

  it("saves supplied vitals and creates specialty walk-in appointments", async () => {
    const clinicId = await insertClinic("Triage Save Vitals Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const patientId = await insertPatient("WithVitals");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const psiId = await insertDepartment(clinicId, {
      name: "Psicología",
      code: "PSI",
    });

    const sent = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId, psiId],
        userId: nurseId,
        providerName: "Synthetic Nurse",
        vitals: completeVitals,
      },
      testDb,
    );
    created.appointments.push(...sent.createdAppointmentIds);
    created.visits.push(sent.visitId);
    if (sent.vitalId) created.vitals.push(sent.vitalId);

    expect(sent.createdAppointmentIds).toHaveLength(2);
    expect(sent.vitalId).toBeTruthy();
    expect(await countVisitVitals(sent.visitId)).toBe(1);

    const vital = await testDb
      .selectFrom("patient_vitals")
      .select(["systolic_bp", "diastolic_bp", "heart_rate", "visit_id"])
      .where("id", "=", sent.vitalId ?? "")
      .executeTakeFirstOrThrow();
    expect(vital.visit_id).toBe(sent.visitId);
    expect(Number(vital.systolic_bp)).toBe(118);
    expect(Number(vital.heart_rate)).toBe(72);
  });

  it("routes a second specialty with blank vitals when today's visit already has vitals", async () => {
    const clinicId = await insertClinic("Triage Existing Vitals Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const patientId = await insertPatient("ExistingVitals");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const psiId = await insertDepartment(clinicId, {
      name: "Psicología",
      code: "PSI",
    });

    const first = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId],
        userId: nurseId,
        providerName: "Synthetic Nurse",
        vitals: completeVitals,
      },
      testDb,
    );
    created.appointments.push(...first.createdAppointmentIds);
    created.visits.push(first.visitId);
    if (first.vitalId) created.vitals.push(first.vitalId);
    expect(await countVisitVitals(first.visitId)).toBe(1);

    const second = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [psiId],
        userId: nurseId,
        providerName: "Synthetic Nurse",
        visitId: first.visitId,
      },
      testDb,
    );
    created.appointments.push(...second.createdAppointmentIds);

    expect(second.visitId).toBe(first.visitId);
    expect(second.createdAppointmentIds).toHaveLength(1);
    expect(second.vitalId).toBeNull();
    expect(await countVisitVitals(first.visitId)).toBe(1);
  });

  it("keeps every specialty routable on a legacy brigade with zero assignments", async () => {
    const clinicId = await insertClinic("Legacy Assignment Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const patientId = await insertPatient("Legacy");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const nutId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });

    const loads = await getTriageSpecialtyLoads(clinicId, testDb);
    expect(loads.every((load) => load.unstaffed === false)).toBe(true);

    const sent = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId, nutId],
        userId: nurseId,
        providerName: "Synthetic Nurse",
        vitals: completeVitals,
      },
      testDb,
    );
    created.appointments.push(...sent.createdAppointmentIds);
    created.visits.push(sent.visitId);
    if (sent.vitalId) created.vitals.push(sent.vitalId);
    expect(sent.createdAppointmentIds).toHaveLength(2);
  });

  it("rejects an unstaffed specialty and accepts a staffed specialty with nobody on duty", async () => {
    const clinicId = await insertClinic("Staffed Assignment Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const doctorId = await insertUser(clinicId, "Assigned Doctor");
    const patientId = await insertPatient("Staffed");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
      metadata: {
        [ASSIGNED_USER_IDS_METADATA_KEY]: [doctorId],
      },
    });
    const nutId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });

    const loads = await getTriageSpecialtyLoads(clinicId, testDb);
    const medical = loads.find((load) => load.id === medId);
    const nutrition = loads.find((load) => load.id === nutId);
    expect(medical?.assignedStaffCount).toBe(1);
    expect(medical?.onDutyCount).toBe(0);
    expect(medical?.unstaffed).toBe(false);
    expect(nutrition?.assignedStaffCount).toBe(0);
    expect(nutrition?.unstaffed).toBe(true);

    const vitals = await recordStationVitals(
      {
        clinicId,
        patientId,
        providerId: nurseId,
        providerName: "Synthetic Nurse",
        vitals: completeVitals,
      },
      testDb,
    );
    created.vitals.push(vitals.vitalId);
    created.visits.push(vitals.visitId);

    await expect(
      sendPatientToSpecialties(
        {
          clinicId,
          patientId,
          departmentIds: [nutId],
          userId: nurseId,
          providerName: "Synthetic Nurse",
          visitId: vitals.visitId,
        },
        testDb,
      ),
    ).rejects.toThrow(TRIAGE_UNSTAFFED_SPECIALTY_ERROR);

    const sent = await sendPatientToSpecialties(
      {
        clinicId,
        patientId,
        departmentIds: [medId],
        userId: nurseId,
        providerName: "Synthetic Nurse",
        visitId: vitals.visitId,
      },
      testDb,
    );
    created.appointments.push(...sent.createdAppointmentIds);
    expect(sent.createdAppointmentIds).toHaveLength(1);
    expect(sent.vitalId).toBeNull();
  });

  it("rejects empty and partial vitals saves, including after today's vitals exist", async () => {
    const clinicId = await insertClinic("Triage Partial Vitals Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const patientId = await insertPatient("PartialVitals");
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });

    await expect(
      recordStationVitals(
        {
          clinicId,
          patientId,
          providerId: nurseId,
          providerName: "Synthetic Nurse",
          vitals: { systolic_bp: 120, diastolic_bp: 80 },
        },
        testDb,
      ),
    ).rejects.toThrow(/height_cm/);

    await expect(
      sendPatientToSpecialties(
        {
          clinicId,
          patientId,
          departmentIds: [medId],
          userId: nurseId,
          providerName: "Synthetic Nurse",
          vitals: { heart_rate: 72 },
        },
        testDb,
      ),
    ).rejects.toThrow(/oxygen_saturation/);

    const saved = await recordStationVitals(
      {
        clinicId,
        patientId,
        providerId: nurseId,
        providerName: "Synthetic Nurse",
        vitals: completeVitals,
      },
      testDb,
    );
    created.vitals.push(saved.vitalId);
    created.visits.push(saved.visitId);

    await expect(
      recordStationVitals(
        {
          clinicId,
          patientId,
          visitId: saved.visitId,
          providerId: nurseId,
          providerName: "Synthetic Nurse",
          vitals: {
            systolic_bp: 122,
            diastolic_bp: 78,
            heart_rate: 74,
          },
        },
        testDb,
      ),
    ).rejects.toThrow(TRIAGE_VITALS_REQUIRED_ERROR);

    await expect(
      sendPatientToSpecialties(
        {
          clinicId,
          patientId,
          departmentIds: [medId],
          userId: nurseId,
          providerName: "Synthetic Nurse",
          visitId: saved.visitId,
          vitals: { systolic_bp: 122, diastolic_bp: 78 },
        },
        testDb,
      ),
    ).rejects.toThrow(/respiratory_rate/);

    expect(await countVisitVitals(saved.visitId)).toBe(1);
  });

  it("saves a complete vital-sign set without routing to a specialty", async () => {
    const clinicId = await insertClinic("Triage Save Only Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const patientId = await insertPatient("SaveOnly");

    const saved = await recordStationVitals(
      {
        clinicId,
        patientId,
        providerId: nurseId,
        providerName: "Synthetic Nurse",
        vitals: completeVitals,
      },
      testDb,
    );
    created.vitals.push(saved.vitalId);
    created.visits.push(saved.visitId);

    const vital = await testDb
      .selectFrom("patient_vitals")
      .select([
        "systolic_bp",
        "height_cm",
        "oxygen_saturation",
        "respiratory_rate",
      ])
      .where("id", "=", saved.vitalId)
      .executeTakeFirstOrThrow();
    expect(Number(vital.systolic_bp)).toBe(118);
    expect(Number(vital.height_cm)).toBe(165);
    expect(Number(vital.oxygen_saturation)).toBe(98);
    expect(Number(vital.respiratory_rate)).toBe(16);

    const appointments = await testDb
      .selectFrom("appointments")
      .select("id")
      .where("patient_id", "=", patientId)
      .where("is_deleted", "=", false)
      .execute();
    expect(appointments).toHaveLength(0);
  });
});
