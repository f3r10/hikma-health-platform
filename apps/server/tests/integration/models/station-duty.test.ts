import { afterEach, describe, expect, it } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import { recordStationVitals, sendPatientToSpecialties } from "@/lib/station-flow";
import {
  claimSpecialtyAppointment,
  getSpecialtyDutyState,
  reassignSpecialtyAppointment,
  setDoctorOnDuty,
  STATION_ON_DUTY_METADATA_KEY,
} from "@/lib/station-duty";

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

async function insertUser(
  clinicId: string,
  input: { name: string; role?: "provider" | "admin" | "super_admin" },
) {
  const id = uuidV1();
  created.users.push(id);
  await testDb
    .insertInto("users")
    .values({
      id,
      name: input.name,
      role: input.role ?? "provider",
      email: `duty-${id}@example.com`,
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

async function insertDepartment(clinicId: string) {
  const id = uuidV1();
  created.departments.push(id);
  await testDb
    .insertInto("clinic_departments")
    .values({
      id,
      clinic_id: clinicId,
      name: "Medicina General",
      code: "MED",
      description: null,
      status: "active",
      can_dispense_medications: false,
      can_perform_labs: false,
      can_perform_imaging: false,
      additional_capabilities: sql`'[]'::jsonb`,
      metadata: sql`${JSON.stringify({ pras: { code: "MED" } })}::jsonb`,
      is_deleted: false,
    })
    .execute();
  return id;
}

async function sendSyntheticPatient(
  clinicId: string,
  departmentId: string,
  nurseId: string,
  givenName: string,
) {
  const patientId = await insertPatient(givenName);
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
  return sent.createdAppointmentIds[0] ?? "";
}

async function appointmentProvider(appointmentId: string) {
  const row = await testDb
    .selectFrom("appointments")
    .select(["provider_id", "current_visit_id"])
    .where("id", "=", appointmentId)
    .executeTakeFirstOrThrow();
  return row;
}

describe("specialty on-duty balancing", () => {
  it("toggles a doctor on duty and off duty without dropping other metadata", async () => {
    const clinicId = await insertClinic("Duty Brigade");
    const doctorId = await insertUser(clinicId, { name: "Doc Synthetic" });
    const departmentId = await insertDepartment(clinicId);

    const on = await setDoctorOnDuty(
      {
        clinicId,
        departmentId,
        userId: doctorId,
        onDuty: true,
      },
      testDb,
    );
    expect(on.onDuty).toBe(true);
    expect(on.since).toBeTruthy();

    const afterOn = await testDb
      .selectFrom("clinic_departments")
      .select("metadata")
      .where("id", "=", departmentId)
      .executeTakeFirstOrThrow();
    const metadataOn = afterOn.metadata as Record<string, unknown>;
    expect(metadataOn.pras).toEqual({ code: "MED" });
    expect(
      (metadataOn[STATION_ON_DUTY_METADATA_KEY] as Record<string, unknown>)[
        doctorId
      ],
    ).toBeTruthy();

    const duty = await getSpecialtyDutyState(
      { clinicId, departmentId, currentUserId: doctorId },
      testDb,
    );
    expect(duty.currentUserOnDuty).toBe(true);
    expect(duty.onDutyDoctors.map((doctor) => doctor.userId)).toEqual([
      doctorId,
    ]);

    const off = await setDoctorOnDuty(
      {
        clinicId,
        departmentId,
        userId: doctorId,
        onDuty: false,
      },
      testDb,
    );
    expect(off.onDuty).toBe(false);

    const afterOff = await testDb
      .selectFrom("clinic_departments")
      .select("metadata")
      .where("id", "=", departmentId)
      .executeTakeFirstOrThrow();
    const metadataOff = afterOff.metadata as Record<string, unknown>;
    expect(metadataOff.pras).toEqual({ code: "MED" });
    expect(metadataOff[STATION_ON_DUTY_METADATA_KEY]).toBeUndefined();
  });

  it("assigns walk-ins to the least-loaded on-duty doctor and then balances", async () => {
    const clinicId = await insertClinic("Balance Brigade");
    const nurseId = await insertUser(clinicId, {
      name: "Nurse Synthetic",
      role: "admin",
    });
    const docA = await insertUser(clinicId, { name: "Doc A" });
    const docB = await insertUser(clinicId, { name: "Doc B" });
    const departmentId = await insertDepartment(clinicId);

    await setDoctorOnDuty(
      { clinicId, departmentId, userId: docA, onDuty: true },
      testDb,
    );
    await sendSyntheticPatient(clinicId, departmentId, nurseId, "Alpha");
    await sendSyntheticPatient(clinicId, departmentId, nurseId, "Bravo");

    const assignedToA = await testDb
      .selectFrom("appointments")
      .select(["id", "provider_id"])
      .where("clinic_id", "=", clinicId)
      .where("is_deleted", "=", false)
      .execute();
    expect(assignedToA).toHaveLength(2);
    expect(assignedToA.every((row) => row.provider_id === docA)).toBe(true);

    await setDoctorOnDuty(
      { clinicId, departmentId, userId: docB, onDuty: true },
      testDb,
    );

    const firstBalance = await sendSyntheticPatient(
      clinicId,
      departmentId,
      nurseId,
      "Charlie",
    );
    expect((await appointmentProvider(firstBalance)).provider_id).toBe(docB);

    const secondBalance = await sendSyntheticPatient(
      clinicId,
      departmentId,
      nurseId,
      "Delta",
    );
    expect((await appointmentProvider(secondBalance)).provider_id).toBe(docB);

    const thirdBalance = await sendSyntheticPatient(
      clinicId,
      departmentId,
      nurseId,
      "Echo",
    );
    expect((await appointmentProvider(thirdBalance)).provider_id).toBe(docA);

    const duty = await getSpecialtyDutyState(
      { clinicId, departmentId, currentUserId: docA },
      testDb,
    );
    expect(
      duty.onDutyDoctors.find((doctor) => doctor.userId === docA)?.waitingCount,
    ).toBe(3);
    expect(
      duty.onDutyDoctors.find((doctor) => doctor.userId === docB)?.waitingCount,
    ).toBe(2);
  });

  it("falls back to an unassigned queue when no doctor is on duty", async () => {
    const clinicId = await insertClinic("Fallback Brigade");
    const nurseId = await insertUser(clinicId, {
      name: "Nurse Synthetic",
      role: "admin",
    });
    await insertUser(clinicId, { name: "Doc Off Duty" });
    const departmentId = await insertDepartment(clinicId);

    const appointmentId = await sendSyntheticPatient(
      clinicId,
      departmentId,
      nurseId,
      "Foxtrot",
    );
    expect((await appointmentProvider(appointmentId)).provider_id).toBeNull();
  });

  it("lets a doctor claim and reassign a waiting specialty appointment", async () => {
    const clinicId = await insertClinic("Claim Brigade");
    const nurseId = await insertUser(clinicId, {
      name: "Nurse Synthetic",
      role: "admin",
    });
    const docA = await insertUser(clinicId, { name: "Doc A" });
    const docB = await insertUser(clinicId, { name: "Doc B" });
    const departmentId = await insertDepartment(clinicId);

    const unassignedId = await sendSyntheticPatient(
      clinicId,
      departmentId,
      nurseId,
      "Golf",
    );
    expect((await appointmentProvider(unassignedId)).provider_id).toBeNull();

    await claimSpecialtyAppointment(
      {
        appointmentId: unassignedId,
        clinicId,
        departmentId,
        userId: docA,
      },
      testDb,
    );
    expect((await appointmentProvider(unassignedId)).provider_id).toBe(docA);

    await claimSpecialtyAppointment(
      {
        appointmentId: unassignedId,
        clinicId,
        departmentId,
        userId: docB,
      },
      testDb,
    );
    expect((await appointmentProvider(unassignedId)).provider_id).toBe(docB);

    await reassignSpecialtyAppointment(
      {
        appointmentId: unassignedId,
        clinicId,
        departmentId,
        providerId: docA,
      },
      testDb,
    );
    expect((await appointmentProvider(unassignedId)).provider_id).toBe(docA);

    await reassignSpecialtyAppointment(
      {
        appointmentId: unassignedId,
        clinicId,
        departmentId,
        providerId: null,
      },
      testDb,
    );
    expect((await appointmentProvider(unassignedId)).provider_id).toBeNull();
  });
});
