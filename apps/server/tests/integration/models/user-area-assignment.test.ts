import { afterEach, describe, expect, it } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import {
  recordStationVitals,
  sendPatientToSpecialties,
  getStationHub,
} from "@/lib/station-flow";
import {
  claimSpecialtyAppointment,
  getSpecialtyDutyState,
  listSpecialtyReassignCandidates,
  pickLeastLoadedOnDutyProvider,
  setDoctorOnDuty,
} from "@/lib/station-duty";
import {
  ASSIGNED_USER_IDS_METADATA_KEY,
  getUserAreaAssignments,
  getUserAssignedDepartmentIds,
  setUserAreaAssignments,
} from "@/lib/user-area-assignment";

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
      email: `area-${id}@example.com`,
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
  input: { name: string; code: string },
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
      can_dispense_medications: input.code === "FAR",
      can_perform_labs: false,
      can_perform_imaging: false,
      additional_capabilities: sql`'[]'::jsonb`,
      metadata: sql`${JSON.stringify({ pras: { code: input.code } })}::jsonb`,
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
    .select(["provider_id"])
    .where("id", "=", appointmentId)
    .executeTakeFirstOrThrow();
  return row.provider_id;
}

describe("user area assignments", () => {
  it("assigns, updates, and reads a user's brigade areas without dropping other metadata", async () => {
    const clinicId = await insertClinic("Area Brigade");
    const doctorId = await insertUser(clinicId, { name: "Doc Areas" });
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const nutId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });

    const assigned = await setUserAreaAssignments(
      { userId: doctorId, clinicId, departmentIds: [medId, nutId] },
      testDb,
    );
    expect(assigned.map((area) => area.departmentId).sort()).toEqual(
      [medId, nutId].sort(),
    );
    expect(await getUserAssignedDepartmentIds(doctorId, clinicId, testDb)).toEqual(
      expect.arrayContaining([medId, nutId]),
    );

    const updated = await setUserAreaAssignments(
      { userId: doctorId, clinicId, departmentIds: [medId] },
      testDb,
    );
    expect(updated.map((area) => area.departmentId)).toEqual([medId]);
    expect(
      (await getUserAreaAssignments(doctorId, testDb, clinicId)).map(
        (area) => area.departmentId,
      ),
    ).toEqual([medId]);

    const med = await testDb
      .selectFrom("clinic_departments")
      .select("metadata")
      .where("id", "=", medId)
      .executeTakeFirstOrThrow();
    const metadata = med.metadata as Record<string, unknown>;
    expect(metadata.pras).toEqual({ code: "MED" });
    expect(metadata[ASSIGNED_USER_IDS_METADATA_KEY]).toEqual([doctorId]);
  });

  it("returns assigned department ids on the station hub for the logged-in user", async () => {
    const clinicId = await insertClinic("Hub Brigade");
    const doctorId = await insertUser(clinicId, { name: "Doc Hub" });
    await insertDepartment(clinicId, {
      name: "Enfermería / triaje",
      code: "ENF",
    });
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    await insertDepartment(clinicId, { name: "Nutrición", code: "NUT" });
    await insertDepartment(clinicId, { name: "Farmacia", code: "FAR" });

    await setUserAreaAssignments(
      { userId: doctorId, clinicId, departmentIds: [medId] },
      testDb,
    );

    const hub = await getStationHub(clinicId, testDb, doctorId);
    expect(hub.assignedDepartmentIds).toEqual([medId]);
    expect(hub.cards.every((card) => card.kind)).toBe(true);
    expect(hub.cards.map((card) => card.kind)).toEqual([
      "triage",
      "specialty",
      "specialty",
      "pharmacy",
    ]);
    expect(hub.cards.find((card) => card.departmentId === medId)?.assigned).toBe(
      true,
    );
    expect(
      hub.cards.find((card) => card.name === "Nutrición")?.assigned,
    ).toBe(false);
  });

  it("keeps existing duty behavior when the brigade has no area assignments", async () => {
    const clinicId = await insertClinic("Fallback Area Brigade");
    const doctorId = await insertUser(clinicId, { name: "Doc Fallback" });
    const nurseId = await insertUser(clinicId, { name: "Nurse Fallback" });
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const nutId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });

    const on = await setDoctorOnDuty(
      { clinicId, departmentId: medId, userId: doctorId, onDuty: true },
      testDb,
    );
    expect(on.onDuty).toBe(true);

    const nurseOn = await setDoctorOnDuty(
      { clinicId, departmentId: nutId, userId: nurseId, onDuty: true },
      testDb,
    );
    expect(nurseOn.onDuty).toBe(true);

    const duty = await getSpecialtyDutyState(
      { clinicId, departmentId: nutId, currentUserId: nurseId },
      testDb,
    );
    expect(duty.brigadeHasAssignments).toBe(false);
    expect(duty.currentUserCanToggleDuty).toBe(true);
    expect(duty.reassignCandidates.map((provider) => provider.userId).sort()).toEqual(
      [doctorId, nurseId].sort(),
    );
  });

  it("scopes En turno, least-loaded assignment, and Reasignar once a specialty has assigned users", async () => {
    const clinicId = await insertClinic("Scoped Duty Brigade");
    const nurseId = await insertUser(clinicId, {
      name: "Nurse Synthetic",
      role: "admin",
    });
    const docA = await insertUser(clinicId, { name: "Doctor A" });
    const docB = await insertUser(clinicId, { name: "Doctor B" });
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const nutId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });

    await setUserAreaAssignments(
      { userId: docA, clinicId, departmentIds: [medId] },
      testDb,
    );
    await setUserAreaAssignments(
      { userId: docB, clinicId, departmentIds: [nutId] },
      testDb,
    );

    await expect(
      setDoctorOnDuty(
        { clinicId, departmentId: medId, userId: docB, onDuty: true },
        testDb,
      ),
    ).rejects.toThrow(/assigned to this specialty/);

    await setDoctorOnDuty(
      { clinicId, departmentId: medId, userId: docA, onDuty: true },
      testDb,
    );

    const appointmentId = await sendSyntheticPatient(
      clinicId,
      medId,
      nurseId,
      "India",
    );
    expect(await appointmentProvider(appointmentId)).toBe(docA);
    expect(
      await pickLeastLoadedOnDutyProvider(clinicId, medId, testDb),
    ).toBe(docA);

    const duty = await getSpecialtyDutyState(
      { clinicId, departmentId: medId, currentUserId: docB },
      testDb,
    );
    expect(duty.specialtyHasAssignments).toBe(true);
    expect(duty.currentUserAssigned).toBe(false);
    expect(duty.currentUserCanToggleDuty).toBe(false);
    expect(duty.reassignCandidates.map((provider) => provider.userId)).toEqual([
      docA,
    ]);
    expect(duty.onDutyDoctors.map((doctor) => doctor.userId)).toEqual([docA]);
  });

  it("lets an overflow provider claim a waiting patient and keeps that assignee in Reasignar", async () => {
    const clinicId = await insertClinic("Overflow Brigade");
    const nurseId = await insertUser(clinicId, {
      name: "Nurse Synthetic",
      role: "admin",
    });
    const docA = await insertUser(clinicId, { name: "Doctor A" });
    const docB = await insertUser(clinicId, { name: "Doctor B" });
    const medId = await insertDepartment(clinicId, {
      name: "Atención médica",
      code: "MED",
    });
    const nutId = await insertDepartment(clinicId, {
      name: "Nutrición",
      code: "NUT",
    });

    await setUserAreaAssignments(
      { userId: docA, clinicId, departmentIds: [medId] },
      testDb,
    );
    await setUserAreaAssignments(
      { userId: docB, clinicId, departmentIds: [nutId] },
      testDb,
    );

    const appointmentId = await sendSyntheticPatient(
      clinicId,
      medId,
      nurseId,
      "Juliet",
    );
    expect(await appointmentProvider(appointmentId)).toBeNull();

    await claimSpecialtyAppointment(
      {
        appointmentId,
        clinicId,
        departmentId: medId,
        userId: docB,
      },
      testDb,
    );
    expect(await appointmentProvider(appointmentId)).toBe(docB);

    const candidates = await listSpecialtyReassignCandidates(
      {
        clinicId,
        departmentId: medId,
        currentProviderId: docB,
      },
      testDb,
    );
    expect(candidates.map((provider) => provider.userId).sort()).toEqual(
      [docA, docB].sort(),
    );
    expect(candidates.some((provider) => provider.userId === docB)).toBe(true);
  });

  it("scopes empty specialties once any brigade area has assigned staff", async () => {
    const clinicId = await insertClinic("Partial Assignment Brigade");
    const nurseId = await insertUser(clinicId, { name: "Nurse Synthetic" });
    const docA = await insertUser(clinicId, { name: "Doctor A" });
    const enfId = await insertDepartment(clinicId, {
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

    await setUserAreaAssignments(
      { userId: nurseId, clinicId, departmentIds: [enfId] },
      testDb,
    );
    await setUserAreaAssignments(
      { userId: docA, clinicId, departmentIds: [medId] },
      testDb,
    );

    await expect(
      setDoctorOnDuty(
        { clinicId, departmentId: medId, userId: nurseId, onDuty: true },
        testDb,
      ),
    ).rejects.toThrow(/assigned to this specialty/);
    await expect(
      setDoctorOnDuty(
        { clinicId, departmentId: nutId, userId: nurseId, onDuty: true },
        testDb,
      ),
    ).rejects.toThrow(/assigned to this specialty/);
    await expect(
      setDoctorOnDuty(
        { clinicId, departmentId: nutId, userId: docA, onDuty: true },
        testDb,
      ),
    ).rejects.toThrow(/assigned to this specialty/);

    const medOn = await setDoctorOnDuty(
      { clinicId, departmentId: medId, userId: docA, onDuty: true },
      testDb,
    );
    expect(medOn.onDuty).toBe(true);

    const dutyBeforeStale = await getSpecialtyDutyState(
      { clinicId, departmentId: nutId, currentUserId: nurseId },
      testDb,
    );
    expect(dutyBeforeStale.brigadeHasAssignments).toBe(true);
    expect(dutyBeforeStale.specialtyHasAssignments).toBe(false);
    expect(dutyBeforeStale.currentUserAssigned).toBe(false);
    expect(dutyBeforeStale.currentUserCanToggleDuty).toBe(false);
    expect(
      dutyBeforeStale.reassignCandidates.map((provider) => provider.userId),
    ).toEqual([]);

    await testDb
      .updateTable("clinic_departments")
      .set({
        metadata: sql`${JSON.stringify({
          pras: { code: "NUT" },
          station_on_duty: {
            [nurseId]: { since: "2026-12-26T08:00:00.000Z" },
          },
        })}::jsonb`,
      })
      .where("id", "=", nutId)
      .execute();

    const blockedPatientId = await insertPatient("KiloBlocked");
    const blockedVitals = await recordStationVitals(
      {
        clinicId,
        patientId: blockedPatientId,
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
    created.vitals.push(blockedVitals.vitalId);
    created.visits.push(blockedVitals.visitId);
    await expect(
      sendPatientToSpecialties(
        {
          clinicId,
          patientId: blockedPatientId,
          departmentIds: [nutId],
          userId: nurseId,
          providerName: "Synthetic Nurse",
          visitId: blockedVitals.visitId,
        },
        testDb,
      ),
    ).rejects.toThrow(/no assigned staff/);

    // Overflow claim still applies to a walk-in that was queued before the
    // specialty became unstaffed, so seed that appointment directly.
    const overflowPatientId = await insertPatient("Kilo");
    const overflowVisitId = uuidV1();
    created.visits.push(overflowVisitId);
    await testDb
      .insertInto("visits")
      .values({
        id: overflowVisitId,
        patient_id: overflowPatientId,
        clinic_id: clinicId,
        provider_id: nurseId,
        provider_name: "Synthetic Nurse",
        check_in_timestamp: sql`now()`,
        metadata: sql`'{}'::jsonb`,
        is_deleted: false,
        created_at: sql`now()`,
        updated_at: sql`now()`,
        last_modified: sql`now()`,
        server_created_at: sql`now()`,
        deleted_at: null,
      })
      .execute();
    const appointmentId = uuidV1();
    created.appointments.push(appointmentId);
    await testDb
      .insertInto("appointments")
      .values({
        id: appointmentId,
        clinic_id: clinicId,
        patient_id: overflowPatientId,
        user_id: nurseId,
        provider_id: null,
        current_visit_id: overflowVisitId,
        fulfilled_visit_id: null,
        timestamp: sql`now()`,
        duration: 30,
        reason: "Walk-in",
        notes: "",
        status: "checked_in",
        departments: sql`${JSON.stringify([
          {
            id: nutId,
            name: "Nutrición",
            status: "pending",
            seen_at: null,
            seen_by: null,
          },
        ])}::jsonb`,
        is_walk_in: true,
        metadata: sql`'{}'::jsonb`,
        is_deleted: false,
        created_at: sql`now()`,
        updated_at: sql`now()`,
        last_modified: sql`now()`,
        server_created_at: sql`now()`,
        deleted_at: null,
      })
      .execute();
    expect(await appointmentProvider(appointmentId)).toBeNull();
    expect(
      await pickLeastLoadedOnDutyProvider(clinicId, nutId, testDb),
    ).toBeNull();

    const duty = await getSpecialtyDutyState(
      { clinicId, departmentId: nutId, currentUserId: nurseId },
      testDb,
    );
    expect(duty.brigadeHasAssignments).toBe(true);
    expect(duty.specialtyHasAssignments).toBe(false);
    expect(duty.currentUserAssigned).toBe(false);
    expect(duty.reassignCandidates.map((provider) => provider.userId)).toEqual(
      [],
    );
    expect(duty.onDutyDoctors).toEqual([]);

    const openCandidates = await listSpecialtyReassignCandidates(
      { clinicId, departmentId: nutId },
      testDb,
    );
    expect(openCandidates).toEqual([]);

    await claimSpecialtyAppointment(
      {
        appointmentId,
        clinicId,
        departmentId: nutId,
        userId: nurseId,
      },
      testDb,
    );
    expect(await appointmentProvider(appointmentId)).toBe(nurseId);

    const overflowCandidates = await listSpecialtyReassignCandidates(
      {
        clinicId,
        departmentId: nutId,
        currentProviderId: nurseId,
      },
      testDb,
    );
    expect(overflowCandidates.map((provider) => provider.userId)).toEqual([
      nurseId,
    ]);
  });
});
