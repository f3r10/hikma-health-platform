import db, { type Database } from "@/db";
import { asMetadataRecord } from "@/lib/pras/catalog";
import { type Kysely, sql } from "kysely";

type AssignmentDb = Kysely<Database>;

/**
 * User → brigade-area assignments live in
 * `clinic_departments.metadata.assigned_user_ids`.
 *
 * `users` has no JSONB `metadata` column. Adding one would need a Postgres
 * migration plus a mobile schema change: `/api/v2/sync` projects `users`
 * through `MOBILE_SYNC_COLUMNS`, and WatermelonDB `users` has no metadata
 * field. `clinic_departments.metadata` already exists, `/api/v2/sync` sends
 * the table with `selectAll()`, mobile stores `metadata` as a JSON object
 * and ignores unknown keys, and devices do not push `clinic_departments`.
 * PRAS reseeds merge metadata and keep unrelated keys, including this list
 * and `station_on_duty`.
 */

export const ASSIGNED_USER_IDS_METADATA_KEY = "assigned_user_ids";

export type ClinicArea = {
  id: string;
  clinicId: string;
  name: string;
  code: string | null;
};

export type UserAreaAssignment = {
  departmentId: string;
  clinicId: string;
  name: string;
  code: string | null;
};

export function parseAssignedUserIds(metadata: unknown): string[] {
  const record = asMetadataRecord(metadata);
  const raw = record[ASSIGNED_USER_IDS_METADATA_KEY];
  if (!Array.isArray(raw)) return [];
  const ids = raw
    .filter((value): value is string => typeof value === "string")
    .map((value) => value.trim())
    .filter((value) => value.length > 0);
  return [...new Set(ids)];
}

export function mergeAssignedUserIds(
  metadata: unknown,
  userIds: string[],
): Record<string, unknown> {
  const next = asMetadataRecord(metadata);
  const unique = [...new Set(userIds.filter((id) => id.length > 0))].sort();
  if (unique.length === 0) {
    delete next[ASSIGNED_USER_IDS_METADATA_KEY];
    return next;
  }
  next[ASSIGNED_USER_IDS_METADATA_KEY] = unique;
  return next;
}

export function departmentHasAssignedUsers(metadata: unknown): boolean {
  return parseAssignedUserIds(metadata).length > 0;
}

export function departmentsHaveAnyAreaAssignments(
  departments: Array<{ metadata: unknown }>,
): boolean {
  return departments.some((row) => departmentHasAssignedUsers(row.metadata));
}

export function userIsAssignedToDepartment(
  metadata: unknown,
  userId: string,
): boolean {
  return parseAssignedUserIds(metadata).includes(userId);
}

/**
 * Legacy open duty is allowed only while the whole brigade has no area
 * assignments. Once any active department has assigned staff, En turno is
 * limited to users assigned to that specific specialty — including
 * specialties that still have zero assigned users.
 */
export function canToggleSpecialtyDuty(input: {
  metadata: unknown;
  userId: string;
  turningOn: boolean;
  currentlyOnDuty: boolean;
  brigadeHasAssignments: boolean;
}): boolean {
  if (!input.brigadeHasAssignments) return true;
  if (userIsAssignedToDepartment(input.metadata, input.userId)) return true;
  // Allow an unassigned user who is already on duty to step off.
  return !input.turningOn && input.currentlyOnDuty;
}

export function filterOnDutyUserIds(
  onDutyUserIds: string[],
  metadata: unknown,
  brigadeHasAssignments: boolean,
): string[] {
  if (!brigadeHasAssignments) return onDutyUserIds;
  const assigned = new Set(parseAssignedUserIds(metadata));
  return onDutyUserIds.filter((userId) => assigned.has(userId));
}

async function loadClinicDepartments(
  database: AssignmentDb,
  clinicId: string,
  lock: boolean,
) {
  let query = database
    .selectFrom("clinic_departments")
    .select([
      "id",
      "clinic_id",
      "name",
      "code",
      "status",
      "is_deleted",
      "metadata",
    ])
    .where("clinic_id", "=", clinicId)
    .where("is_deleted", "=", false)
    .orderBy("name", "asc");

  if (lock) {
    query = query.forUpdate();
  }

  return query.execute();
}

async function writeDepartmentMetadata(
  database: AssignmentDb,
  departmentId: string,
  clinicId: string,
  metadata: Record<string, unknown>,
): Promise<void> {
  await database
    .updateTable("clinic_departments")
    .set({
      metadata: sql`${JSON.stringify(metadata)}::jsonb`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
    })
    .where("id", "=", departmentId)
    .where("clinic_id", "=", clinicId)
    .execute();
}

export async function listClinicAreas(
  clinicId: string,
  database: AssignmentDb = db,
): Promise<ClinicArea[]> {
  const rows = await loadClinicDepartments(database, clinicId, false);
  return rows
    .filter((row) => row.status === "active")
    .map((row) => ({
      id: row.id,
      clinicId: row.clinic_id,
      name: row.name,
      code: row.code,
    }));
}

export async function clinicHasAnyAreaAssignments(
  clinicId: string,
  database: AssignmentDb = db,
): Promise<boolean> {
  const rows = await loadClinicDepartments(database, clinicId, false);
  return departmentsHaveAnyAreaAssignments(
    rows.filter((row) => row.status === "active"),
  );
}

export async function getUserAssignedDepartmentIds(
  userId: string,
  clinicId: string,
  database: AssignmentDb = db,
): Promise<string[]> {
  const rows = await loadClinicDepartments(database, clinicId, false);
  return rows
    .filter((row) => row.status === "active")
    .filter((row) => userIsAssignedToDepartment(row.metadata, userId))
    .map((row) => row.id);
}

export async function getUserAreaAssignments(
  userId: string,
  database: AssignmentDb = db,
  clinicId?: string | null,
): Promise<UserAreaAssignment[]> {
  let query = database
    .selectFrom("clinic_departments")
    .select(["id", "clinic_id", "name", "code", "status", "is_deleted", "metadata"])
    .where("is_deleted", "=", false)
    .where("status", "=", "active");

  if (clinicId) {
    query = query.where("clinic_id", "=", clinicId);
  }

  const rows = await query.orderBy("name", "asc").execute();
  return rows
    .filter((row) => userIsAssignedToDepartment(row.metadata, userId))
    .map((row) => ({
      departmentId: row.id,
      clinicId: row.clinic_id,
      name: row.name,
      code: row.code,
    }));
}

export async function listUserAreaAssignmentsByUserId(
  database: AssignmentDb = db,
): Promise<Record<string, UserAreaAssignment[]>> {
  const rows = await database
    .selectFrom("clinic_departments")
    .select(["id", "clinic_id", "name", "code", "status", "is_deleted", "metadata"])
    .where("is_deleted", "=", false)
    .where("status", "=", "active")
    .orderBy("name", "asc")
    .execute();

  const byUser: Record<string, UserAreaAssignment[]> = {};
  for (const row of rows) {
    const assignment: UserAreaAssignment = {
      departmentId: row.id,
      clinicId: row.clinic_id,
      name: row.name,
      code: row.code,
    };
    for (const userId of parseAssignedUserIds(row.metadata)) {
      const list = byUser[userId] ?? [];
      list.push(assignment);
      byUser[userId] = list;
    }
  }
  return byUser;
}

export async function listAssignedUsersForDepartment(
  clinicId: string,
  departmentId: string,
  database: AssignmentDb = db,
): Promise<string[]> {
  const row = await database
    .selectFrom("clinic_departments")
    .select(["id", "clinic_id", "status", "is_deleted", "metadata"])
    .where("id", "=", departmentId)
    .where("clinic_id", "=", clinicId)
    .executeTakeFirst();

  if (!row || row.is_deleted || row.status !== "active") return [];
  return parseAssignedUserIds(row.metadata);
}

async function setUserAssignedOnClinicDepartments(
  database: AssignmentDb,
  input: {
    userId: string;
    clinicId: string;
    departmentIds: string[];
  },
): Promise<void> {
  const selected = new Set(
    input.departmentIds.filter((id) => typeof id === "string" && id.length > 0),
  );
  const rows = await loadClinicDepartments(database, input.clinicId, true);
  const activeIds = new Set(
    rows.filter((row) => row.status === "active").map((row) => row.id),
  );

  for (const departmentId of selected) {
    if (!activeIds.has(departmentId)) {
      throw new Error("Area is not an active department of this brigade");
    }
  }

  for (const row of rows) {
    const current = parseAssignedUserIds(row.metadata);
    const shouldAssign = row.status === "active" && selected.has(row.id);
    const isAssigned = current.includes(input.userId);
    if (shouldAssign === isAssigned) continue;

    const nextIds = shouldAssign
      ? [...current, input.userId]
      : current.filter((id) => id !== input.userId);
    await writeDepartmentMetadata(
      database,
      row.id,
      row.clinic_id,
      mergeAssignedUserIds(row.metadata, nextIds),
    );
  }
}

export async function setUserAreaAssignments(
  input: {
    userId: string;
    clinicId: string;
    departmentIds: string[];
    previousClinicId?: string | null;
  },
  database: AssignmentDb = db,
): Promise<UserAreaAssignment[]> {
  if (!input.userId || !input.clinicId) {
    throw new Error("User and brigade are required to assign areas");
  }

  await database.transaction().execute(async (trx) => {
    if (
      input.previousClinicId &&
      input.previousClinicId !== input.clinicId
    ) {
      await setUserAssignedOnClinicDepartments(trx, {
        userId: input.userId,
        clinicId: input.previousClinicId,
        departmentIds: [],
      });
    }

    await setUserAssignedOnClinicDepartments(trx, {
      userId: input.userId,
      clinicId: input.clinicId,
      departmentIds: input.departmentIds,
    });
  });

  return getUserAreaAssignments(input.userId, database, input.clinicId);
}

export async function clearUserAreaAssignments(
  userId: string,
  database: AssignmentDb = db,
): Promise<void> {
  const rows = await database
    .selectFrom("clinic_departments")
    .select(["id", "clinic_id", "metadata"])
    .where("is_deleted", "=", false)
    .execute();

  await database.transaction().execute(async (trx) => {
    for (const row of rows) {
      const current = parseAssignedUserIds(row.metadata);
      if (!current.includes(userId)) continue;
      await writeDepartmentMetadata(
        trx,
        row.id,
        row.clinic_id,
        mergeAssignedUserIds(
          row.metadata,
          current.filter((id) => id !== userId),
        ),
      );
    }
  });
}
