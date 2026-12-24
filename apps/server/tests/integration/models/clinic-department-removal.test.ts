import { afterEach, describe, expect, it } from "vitest";
import { v1 as uuidV1 } from "uuid";
import { testDb } from "../setup";
import {
  createOrReviveClinicDepartment,
  DepartmentSetupError,
  removeClinicDepartment,
} from "@/lib/clinic-departments";
import { seedPrasDepartments } from "@/lib/pras/seed";

const clinicIds: string[] = [];

afterEach(async () => {
  if (clinicIds.length === 0) return;
  await testDb
    .deleteFrom("clinic_departments")
    .where("clinic_id", "in", clinicIds)
    .execute();
  await testDb.deleteFrom("clinics").where("id", "in", clinicIds).execute();
  clinicIds.length = 0;
});

const insertClinic = async () => {
  const id = uuidV1();
  clinicIds.push(id);
  await testDb
    .insertInto("clinics")
    .values({
      id,
      name: "Removal Test Clinic",
      is_deleted: false,
      is_archived: false,
    })
    .execute();
  return id;
};

const rows = (clinicId: string) =>
  testDb
    .selectFrom("clinic_departments")
    .selectAll()
    .where("clinic_id", "=", clinicId)
    .orderBy("code", "asc")
    .execute();

const activeRows = (clinicId: string) =>
  testDb
    .selectFrom("clinic_departments")
    .select(["id", "code", "name"])
    .where("clinic_id", "=", clinicId)
    .where("status", "=", "active")
    .where("is_deleted", "=", false)
    .execute();

describe("removeClinicDepartment", () => {
  it("soft-deletes the row and leaves the id for later appointments", async () => {
    const clinicId = await insertClinic();
    const seeded = await seedPrasDepartments(testDb, clinicId);
    const nutrition = seeded.created.find((row) => row.code === "NUT");
    expect(nutrition).toBeTruthy();

    const removed = await removeClinicDepartment(testDb, {
      clinicId,
      departmentId: nutrition?.id ?? "",
    });
    expect(removed.departmentId).toBe(nutrition?.id);

    const after = await rows(clinicId);
    expect(after).toHaveLength(6);
    const stored = after.find((row) => row.id === nutrition?.id);
    expect(stored?.is_deleted).toBe(true);
    expect(stored?.deleted_at).toBeTruthy();
    expect(stored?.name).toBe("Nutrición");

    const visible = await activeRows(clinicId);
    expect(visible.map((row) => row.code).sort()).toEqual([
      "ENF",
      "FAR",
      "MED",
      "ODO",
      "PSI",
    ]);
  });

  it("refuses a department that belongs to another clinic", async () => {
    const clinicId = await insertClinic();
    const otherClinicId = await insertClinic();
    const seeded = await seedPrasDepartments(testDb, clinicId);
    const nursing = seeded.created.find((row) => row.code === "ENF");

    await expect(
      removeClinicDepartment(testDb, {
        clinicId: otherClinicId,
        departmentId: nursing?.id ?? "",
      }),
    ).rejects.toMatchObject({ code: "not_found" });

    const stored = (await rows(clinicId)).find((row) => row.code === "ENF");
    expect(stored?.is_deleted).toBe(false);
  });

  it("refuses a department that is already removed", async () => {
    const clinicId = await insertClinic();
    const seeded = await seedPrasDepartments(testDb, clinicId);
    const psychology = seeded.created.find((row) => row.code === "PSI");
    await removeClinicDepartment(testDb, {
      clinicId,
      departmentId: psychology?.id ?? "",
    });

    await expect(
      removeClinicDepartment(testDb, {
        clinicId,
        departmentId: psychology?.id ?? "",
      }),
    ).rejects.toBeInstanceOf(DepartmentSetupError);
  });
});

describe("adding a removed department again", () => {
  it("revives the same row when PRAS areas are added again", async () => {
    const clinicId = await insertClinic();
    const first = await seedPrasDepartments(testDb, clinicId);
    const nutritionId = first.created.find((row) => row.code === "NUT")?.id;
    expect(nutritionId).toBeTruthy();

    await removeClinicDepartment(testDb, {
      clinicId,
      departmentId: nutritionId ?? "",
    });

    const second = await seedPrasDepartments(testDb, clinicId);
    expect(second.revived).toEqual([{ id: nutritionId, code: "NUT" }]);
    expect(second.created).toEqual([]);

    const stored = (await rows(clinicId)).find((row) => row.code === "NUT");
    expect(stored?.id).toBe(nutritionId);
    expect(stored?.is_deleted).toBe(false);
    expect(stored?.deleted_at).toBeNull();
    expect(stored?.status).toBe("active");
    expect(await activeRows(clinicId)).toHaveLength(6);
  });

  it("revives the same row when the department is added by code", async () => {
    const clinicId = await insertClinic();
    const first = await seedPrasDepartments(testDb, clinicId);
    const nutritionId = first.created.find((row) => row.code === "NUT")?.id ?? "";
    await removeClinicDepartment(testDb, {
      clinicId,
      departmentId: nutritionId,
    });

    const revived = await createOrReviveClinicDepartment(testDb, {
      clinicId,
      name: "Nutrición de brigada",
      code: "nut",
      description: "Vuelve a la brigada",
      can_dispense_medications: false,
      can_perform_labs: false,
    });

    expect(revived).toEqual({ departmentId: nutritionId, revived: true });
    const stored = (await rows(clinicId)).filter((row) => row.code === "NUT");
    expect(stored).toHaveLength(1);
    expect(stored[0]?.name).toBe("Nutrición de brigada");
    expect(stored[0]?.is_deleted).toBe(false);
    expect(stored[0]?.deleted_at).toBeNull();
    expect(stored[0]?.status).toBe("active");
  });

  it("rejects a second live department with the same code", async () => {
    const clinicId = await insertClinic();
    await seedPrasDepartments(testDb, clinicId);

    await expect(
      createOrReviveClinicDepartment(testDb, {
        clinicId,
        name: "Otra nutrición",
        code: "NUT",
        can_dispense_medications: false,
        can_perform_labs: false,
      }),
    ).rejects.toMatchObject({ code: "code_taken" });

    expect((await rows(clinicId)).filter((row) => row.code === "NUT")).toHaveLength(
      1,
    );
  });

  it("revives a removed department that has no code by its name", async () => {
    const clinicId = await insertClinic();
    const created = await createOrReviveClinicDepartment(testDb, {
      clinicId,
      name: "Trabajo social",
      code: "",
      can_dispense_medications: false,
      can_perform_labs: false,
    });
    await removeClinicDepartment(testDb, {
      clinicId,
      departmentId: created.departmentId,
    });

    const revived = await createOrReviveClinicDepartment(testDb, {
      clinicId,
      name: "trabajo social",
      can_dispense_medications: false,
      can_perform_labs: true,
    });

    expect(revived).toEqual({
      departmentId: created.departmentId,
      revived: true,
    });
    const stored = (await rows(clinicId)).find(
      (row) => row.id === created.departmentId,
    );
    expect(stored?.is_deleted).toBe(false);
    expect(stored?.can_perform_labs).toBe(true);
  });
});
