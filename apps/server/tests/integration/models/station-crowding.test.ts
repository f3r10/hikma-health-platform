import { afterEach, describe, expect, it } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import {
  getSpecialtyQueue,
  recordStationVitals,
  sendPatientToSpecialties,
} from "@/lib/station-flow";
import { getTriageSpecialtyLoads } from "@/lib/station-crowding-load";
import { STATION_ON_DUTY_METADATA_KEY } from "@/lib/station-duty";
import { ASSIGNED_USER_IDS_METADATA_KEY } from "@/lib/user-area-assignment";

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
      email: `crowd-${id}@example.com`,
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

async function queuePatients(
  clinicId: string,
  departmentId: string,
  nurseId: string,
  count: number,
  prefix: string,
) {
  for (let index = 0; index < count; index += 1) {
    const patientId = await insertPatient(`${prefix}${index + 1}`);
    const vitals = await recordStationVitals(
      {
        clinicId,
        patientId,
        providerId: nurseId,
        providerName: "Synthetic Nurse",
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
        userId: nurseId,
        providerName: "Synthetic Nurse",
        visitId: vitals.visitId,
      },
      testDb,
    );
    created.appointments.push(...sent.createdAppointmentIds);
    created.visits.push(sent.visitId);
  }
}

describe("triage specialty loads", () => {
  it("matches specialty-queue waiting counts and scoped on-duty counts", async () => {
    const clinicId = await insertClinic("Crowding Brigade");
    const nurseId = await insertUser(clinicId, "Synthetic Nurse");
    const assignedDoctor = await insertUser(clinicId, "Assigned Doctor");
    const staleDoctor = await insertUser(clinicId, "Stale Doctor");
    const secondDoctor = await insertUser(clinicId, "Second Doctor");

    const nutritionId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
      metadata: {
        [ASSIGNED_USER_IDS_METADATA_KEY]: [assignedDoctor],
        [STATION_ON_DUTY_METADATA_KEY]: {
          [assignedDoctor]: { since: "2026-12-26T08:00:00.000Z" },
          [staleDoctor]: { since: "2026-12-26T07:00:00.000Z" },
        },
      },
    });
    const psychologyId = await insertDepartment(clinicId, {
      name: "Psicología",
      code: "PSI",
      metadata: {
        [ASSIGNED_USER_IDS_METADATA_KEY]: [assignedDoctor, secondDoctor],
        [STATION_ON_DUTY_METADATA_KEY]: {
          [assignedDoctor]: { since: "2026-12-26T08:00:00.000Z" },
          [secondDoctor]: { since: "2026-12-26T08:05:00.000Z" },
        },
      },
    });
    const medicalId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
      metadata: {
        [ASSIGNED_USER_IDS_METADATA_KEY]: [assignedDoctor],
      },
    });

    await queuePatients(clinicId, nutritionId, nurseId, 11, "Nut");
    await queuePatients(clinicId, psychologyId, nurseId, 12, "Psi");
    await queuePatients(clinicId, medicalId, nurseId, 3, "Med");

    const loads = await getTriageSpecialtyLoads(clinicId, testDb);
    const nutritionQueue = await getSpecialtyQueue(
      clinicId,
      nutritionId,
      testDb,
    );
    const psychologyQueue = await getSpecialtyQueue(
      clinicId,
      psychologyId,
      testDb,
    );

    const nutrition = loads.find((row) => row.id === nutritionId);
    const psychology = loads.find((row) => row.id === psychologyId);
    const medical = loads.find((row) => row.id === medicalId);

    expect(nutrition?.waitingCount).toBe(nutritionQueue.waiting.length);
    expect(nutrition?.waitingCount).toBe(11);
    expect(nutrition?.onDutyCount).toBe(1);
    expect(nutrition?.crowded).toBe(true);

    expect(psychology?.waitingCount).toBe(psychologyQueue.waiting.length);
    expect(psychology?.waitingCount).toBe(12);
    expect(psychology?.onDutyCount).toBe(2);
    expect(psychology?.crowded).toBe(false);

    expect(medical?.waitingCount).toBe(3);
    expect(medical?.onDutyCount).toBe(0);
    expect(medical?.crowded).toBe(false);
    expect(medical?.isMedicalCare).toBe(true);
  });
});
