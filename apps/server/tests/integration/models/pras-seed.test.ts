import { afterEach, describe, expect, it } from "vitest";
import { sql } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import {
  PRAS_DEPARTMENTS,
  permissionsForProfile,
  prasLabel,
} from "@/lib/pras/catalog";
import {
  applyPrasProfile,
  PrasSetupError,
  seedPrasDepartments,
} from "@/lib/pras/seed";

const clinicIds: string[] = [];
const userIds: string[] = [];

afterEach(async () => {
  if (userIds.length > 0) {
    await testDb
      .deleteFrom("user_clinic_permissions")
      .where("user_id", "in", userIds)
      .execute();
    await testDb.deleteFrom("users").where("id", "in", userIds).execute();
    userIds.length = 0;
  }
  if (clinicIds.length > 0) {
    await testDb
      .deleteFrom("clinic_departments")
      .where("clinic_id", "in", clinicIds)
      .execute();
    await testDb.deleteFrom("clinics").where("id", "in", clinicIds).execute();
    clinicIds.length = 0;
  }
});

const insertClinic = async (name = "PRAS Test Clinic") => {
  const id = uuidV1();
  clinicIds.push(id);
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
};

const insertUser = async (clinicId: string) => {
  const id = uuidV1();
  userIds.push(id);
  await testDb
    .insertInto("users")
    .values({
      id,
      name: "PRAS Test User",
      role: "provider",
      email: `pras-${id}@seed.invalid`,
      hashed_password: "not-a-real-hash",
      clinic_id: clinicId,
      is_deleted: false,
    })
    .execute();
  return id;
};

const departmentRows = (clinicId: string) =>
  testDb
    .selectFrom("clinic_departments")
    .selectAll()
    .where("clinic_id", "=", clinicId)
    .orderBy("code", "asc")
    .execute();

describe("seedPrasDepartments", () => {
  it("creates the six areas once and updates the same rows on the next run", async () => {
    const clinicId = await insertClinic();
    const otherClinicId = await insertClinic("Other clinic");
    await testDb
      .insertInto("clinic_departments")
      .values({
        id: uuidV1(),
        clinic_id: otherClinicId,
        name: "Keep me",
        code: "ENF",
        status: "active",
        can_dispense_medications: false,
        can_perform_labs: false,
        can_perform_imaging: false,
        is_deleted: false,
      })
      .execute();

    const first = await seedPrasDepartments(testDb, clinicId);
    expect(first.dryRun).toBe(false);
    expect(first.created.map((row) => row.code)).toEqual([
      "ENF",
      "MED",
      "NUT",
      "PSI",
      "ODO",
      "FAR",
    ]);
    expect(first.updated).toEqual([]);
    expect(first.revived).toEqual([]);

    const created = await departmentRows(clinicId);
    expect(created).toHaveLength(6);
    expect(created.map((row) => row.name).sort()).toEqual(
      [...PRAS_DEPARTMENTS.map((department) => prasLabel(department.name))].sort(),
    );
    const pharmacy = created.find((row) => row.code === "FAR");
    expect(pharmacy?.can_dispense_medications).toBe(true);
    expect(pharmacy?.metadata).toMatchObject({
      pras: { labels: { es: "Farmacia", en: "Pharmacy" } },
    });
    for (const row of created) {
      if (row.code !== "FAR") expect(row.can_dispense_medications).toBe(false);
    }

    await testDb
      .updateTable("clinic_departments")
      .set({
        name: "Renamed",
        status: "inactive",
        metadata: sql`${JSON.stringify({ local_note: "keep" })}::jsonb`,
        can_dispense_medications: false,
      })
      .where("id", "=", pharmacy?.id ?? "")
      .execute();

    const second = await seedPrasDepartments(testDb, clinicId);
    expect(second.created).toEqual([]);
    expect(second.revived).toEqual([]);
    expect(second.updated.map((row) => row.id).sort()).toEqual(
      created.map((row) => row.id).sort(),
    );

    const after = await departmentRows(clinicId);
    expect(after).toHaveLength(6);
    const restored = after.find((row) => row.code === "FAR");
    expect(restored?.id).toBe(pharmacy?.id);
    expect(restored?.name).toBe("Farmacia");
    expect(restored?.status).toBe("active");
    expect(restored?.can_dispense_medications).toBe(true);
    expect(restored?.metadata).toMatchObject({
      local_note: "keep",
      pras: { code: "FAR" },
    });

    const untouched = await departmentRows(otherClinicId);
    expect(untouched).toHaveLength(1);
    expect(untouched[0]?.name).toBe("Keep me");
  });

  it("revives a soft-deleted area instead of inserting a second row", async () => {
    const clinicId = await insertClinic();
    const first = await seedPrasDepartments(testDb, clinicId);
    const nutritionId = first.created.find((row) => row.code === "NUT")?.id;
    expect(nutritionId).toBeTruthy();

    await testDb
      .updateTable("clinic_departments")
      .set({
        is_deleted: true,
        deleted_at: sql`now()`,
      })
      .where("id", "=", nutritionId ?? "")
      .execute();

    const second = await seedPrasDepartments(testDb, clinicId);
    expect(second.revived).toEqual([{ id: nutritionId, code: "NUT" }]);
    expect(second.created).toEqual([]);

    const rows = await departmentRows(clinicId);
    expect(rows.filter((row) => row.code === "NUT")).toHaveLength(1);
    expect(rows.find((row) => row.code === "NUT")?.is_deleted).toBe(false);
  });

  it("does not write on a dry run", async () => {
    const clinicId = await insertClinic();
    const preview = await seedPrasDepartments(testDb, clinicId, {
      dryRun: true,
    });
    expect(preview.dryRun).toBe(true);
    expect(preview.created).toHaveLength(6);
    expect(await departmentRows(clinicId)).toEqual([]);

    await seedPrasDepartments(testDb, clinicId);
    expect(await departmentRows(clinicId)).toHaveLength(6);
  });

  it("refuses a missing clinic and writes nothing", async () => {
    const missing = uuidV1();
    await expect(seedPrasDepartments(testDb, missing)).rejects.toBeInstanceOf(
      PrasSetupError,
    );
    const rows = await testDb
      .selectFrom("clinic_departments")
      .select("id")
      .where("clinic_id", "=", missing)
      .execute();
    expect(rows).toEqual([]);
  });
});

describe("applyPrasProfile", () => {
  it("writes each profile's flags and replaces them on the same row", async () => {
    const clinicId = await insertClinic();
    const userId = await insertUser(clinicId);

    const nursing = await applyPrasProfile(testDb, {
      userId,
      clinicId,
      profileId: "enfermeria",
      actorId: userId,
    });
    expect(nursing.created).toBe(true);
    expect(nursing.label).toBe("Enfermería");
    expect(nursing.permissions).toEqual(permissionsForProfile("enfermeria"));

    await testDb
      .updateTable("user_clinic_permissions")
      .set({ can_delete_records: true, can_prescribe_medications: true })
      .where("user_id", "=", userId)
      .where("clinic_id", "=", clinicId)
      .execute();

    const again = await applyPrasProfile(testDb, {
      userId,
      clinicId,
      profileId: "enfermeria",
      actorId: userId,
    });
    expect(again.created).toBe(false);
    expect(again.previous?.can_delete_records).toBe(true);
    expect(again.permissions.can_prescribe_medications).toBe(false);
    expect(again.permissions.can_delete_records).toBe(false);

    const physician = await applyPrasProfile(testDb, {
      userId,
      clinicId,
      profileId: "medico",
      actorId: userId,
    });
    expect(physician.permissions).toEqual(permissionsForProfile("medico"));

    const pharmacy = await applyPrasProfile(testDb, {
      userId,
      clinicId,
      profileId: "farmacia",
      actorId: userId,
    });
    expect(pharmacy.permissions).toEqual(permissionsForProfile("farmacia"));
    expect(pharmacy.permissions.is_clinic_admin).toBe(false);

    const rows = await testDb
      .selectFrom("user_clinic_permissions")
      .selectAll()
      .where("user_id", "=", userId)
      .execute();
    expect(rows).toHaveLength(1);
    expect(rows[0]?.can_dispense_medications).toBe(true);
    expect(rows[0]?.can_prescribe_medications).toBe(false);
    expect(rows[0]?.can_register_patients).toBe(false);
    expect(rows[0]?.can_view_history).toBe(true);

    const role = await testDb
      .selectFrom("users")
      .select("role")
      .where("id", "=", userId)
      .executeTakeFirstOrThrow();
    expect(role.role).toBe("provider");
  });

  it("does not write a profile on a dry run", async () => {
    const clinicId = await insertClinic();
    const userId = await insertUser(clinicId);
    const preview = await applyPrasProfile(
      testDb,
      {
        userId,
        clinicId,
        profileId: "medico",
        actorId: userId,
      },
      { dryRun: true },
    );
    expect(preview.dryRun).toBe(true);
    expect(preview.permissions.can_prescribe_medications).toBe(true);
    const rows = await testDb
      .selectFrom("user_clinic_permissions")
      .select("user_id")
      .where("user_id", "=", userId)
      .execute();
    expect(rows).toEqual([]);
  });

  it("rejects an unknown profile and a missing user", async () => {
    const clinicId = await insertClinic();
    const userId = await insertUser(clinicId);
    await expect(
      applyPrasProfile(testDb, {
        userId,
        clinicId,
        profileId: "odontologia",
        actorId: userId,
      }),
    ).rejects.toBeInstanceOf(PrasSetupError);

    await expect(
      applyPrasProfile(testDb, {
        userId: uuidV1(),
        clinicId,
        profileId: "farmacia",
        actorId: userId,
      }),
    ).rejects.toBeInstanceOf(PrasSetupError);

    const rows = await testDb
      .selectFrom("user_clinic_permissions")
      .select("user_id")
      .where("clinic_id", "=", clinicId)
      .execute();
    expect(rows).toEqual([]);
  });
});
