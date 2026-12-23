import { sql, type Kysely } from "kysely";
import { v1 as uuidV1 } from "uuid";
import { normalizeDepartmentCode } from "@/lib/pras/catalog";

/**
 * Remove and restore clinic departments without dropping the row.
 *
 * Soft-delete (`is_deleted` and `deleted_at`) is the pattern mobile sync
 * already understands: a later pull sends the id as deleted, so the
 * department leaves the device. `status = inactive` would stay on the
 * device, and the appointment picker lists every synced department.
 * The row itself stays, so an appointment that stored the department id
 * still points at the same record.
 *
 * Adding the department again revives that row when the code matches
 * (or the name, if no code was entered). A live department with the same
 * code is left alone and the add is rejected, so the clinic does not get
 * two rows for one code.
 */

type DepartmentDb = Kysely<any>;

export class DepartmentSetupError extends Error {
  readonly code: "not_found" | "code_taken";

  constructor(code: "not_found" | "code_taken", message: string) {
    super(message);
    this.name = "DepartmentSetupError";
    this.code = code;
  }
}

export type DepartmentWriteInput = {
  clinicId: string;
  name: string;
  code?: string | null;
  description?: string | null;
  can_dispense_medications: boolean;
  can_perform_labs: boolean;
};

export type DepartmentWriteResult = {
  departmentId: string;
  revived: boolean;
};

const deleted = (value: boolean | null | undefined): boolean => value === true;

const normalizeName = (name: string): string => name.trim().toLowerCase();

type DepartmentRow = {
  id: string;
  name: string;
  code: string | null;
  is_deleted: boolean | null;
  created_at: Date | string;
};

async function departmentsForClinic(
  db: DepartmentDb,
  clinicId: string,
): Promise<DepartmentRow[]> {
  return db
    .selectFrom("clinic_departments")
    .select(["id", "name", "code", "is_deleted", "created_at"])
    .where("clinic_id", "=", clinicId)
    .orderBy("created_at", "asc")
    .orderBy("id", "asc")
    .execute();
}

function matchForWrite(
  rows: readonly DepartmentRow[],
  input: DepartmentWriteInput,
): { live?: DepartmentRow; deleted?: DepartmentRow } {
  const code = normalizeDepartmentCode(input.code);
  if (code) {
    const matches = rows.filter(
      (row) => normalizeDepartmentCode(row.code) === code,
    );
    return {
      live: matches.find((row) => !deleted(row.is_deleted)),
      deleted: matches.find((row) => deleted(row.is_deleted)),
    };
  }

  const name = normalizeName(input.name);
  const matches = rows.filter((row) => normalizeName(row.name) === name);
  return {
    live: matches.find((row) => !deleted(row.is_deleted)),
    deleted: matches.find((row) => deleted(row.is_deleted)),
  };
}

export async function removeClinicDepartment(
  db: DepartmentDb,
  input: { clinicId: string; departmentId: string },
): Promise<{ departmentId: string; name: string }> {
  const row = await db
    .selectFrom("clinic_departments")
    .select(["id", "name", "clinic_id", "is_deleted"])
    .where("id", "=", input.departmentId)
    .where("clinic_id", "=", input.clinicId)
    .executeTakeFirst();

  if (!row || deleted(row.is_deleted)) {
    throw new DepartmentSetupError(
      "not_found",
      "Department was not found at this clinic.",
    );
  }

  await db
    .updateTable("clinic_departments")
    .set({
      is_deleted: true,
      deleted_at: sql`now()`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
    })
    .where("id", "=", row.id)
    .where("clinic_id", "=", input.clinicId)
    .where("is_deleted", "is not", true)
    .execute();

  return { departmentId: row.id, name: row.name };
}

export async function createOrReviveClinicDepartment(
  db: DepartmentDb,
  input: DepartmentWriteInput,
): Promise<DepartmentWriteResult> {
  const name = input.name.trim();
  const code = normalizeDepartmentCode(input.code);
  const description = input.description?.trim() ? input.description.trim() : null;

  return db.transaction().execute(async (trx) => {
    const clinic = await trx
      .selectFrom("clinics")
      .select(["id", "is_deleted"])
      .where("id", "=", input.clinicId)
      .forUpdate()
      .executeTakeFirst();

    if (!clinic || deleted(clinic.is_deleted)) {
      throw new DepartmentSetupError(
        "not_found",
        "Clinic was not found.",
      );
    }

    const rows = await departmentsForClinic(trx, input.clinicId);
    const match = matchForWrite(rows, { ...input, name, code });

    if (match.live && code) {
      throw new DepartmentSetupError(
        "code_taken",
        "A department with this code already exists.",
      );
    }

    if (!match.live && match.deleted) {
      await trx
        .updateTable("clinic_departments")
        .set({
          name,
          code,
          description,
          status: "active",
          can_dispense_medications: input.can_dispense_medications,
          can_perform_labs: input.can_perform_labs,
          is_deleted: false,
          deleted_at: null,
          updated_at: sql`now()`,
          last_modified: sql`now()`,
        })
        .where("id", "=", match.deleted.id)
        .where("clinic_id", "=", input.clinicId)
        .execute();

      return { departmentId: match.deleted.id, revived: true };
    }

    const departmentId = uuidV1();
    await trx
      .insertInto("clinic_departments")
      .values({
        id: departmentId,
        clinic_id: input.clinicId,
        name,
        code,
        description,
        status: "active",
        can_dispense_medications: input.can_dispense_medications,
        can_perform_labs: input.can_perform_labs,
        can_perform_imaging: false,
        additional_capabilities: sql`${JSON.stringify([])}::jsonb`,
        metadata: sql`${JSON.stringify({})}::jsonb`,
        is_deleted: false,
        deleted_at: null,
        created_at: sql`now()`,
        updated_at: sql`now()`,
        last_modified: sql`now()`,
        server_created_at: sql`now()`,
      })
      .execute();

    return { departmentId, revived: false };
  });
}
