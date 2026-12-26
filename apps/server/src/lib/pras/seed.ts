import { sql, type Kysely } from "kysely";
import { v1 as uuidV1 } from "uuid";
import {
  PRAS_PERMISSION_KEYS,
  mergePrasMetadata,
  permissionsForProfile,
  planPrasDepartments,
  prasLabel,
  profileById,
  type DepartmentPlanStep,
  type DepartmentSnapshot,
  type PrasPermissionFlags,
  type PrasPermissionKey,
} from "./catalog";

/**
 * Writes the PRAS areas and profiles. Opt-in: server start does not call this.
 * Pass a Kysely instance so the admin app, the CLI and tests share one path.
 * The app pool and the test client use different Kysely generics, so this
 * accepts either. The queries are covered by the integration tests.
 *
 * Re-running departments keeps the same row ids (mobile syncs this table in
 * full, and appointments store the department id). Names, descriptions,
 * status and the three capability flags are reset to the catalog. Other
 * metadata keys and additional_capabilities are left as they are.
 * A soft-deleted PRAS row is revived instead of inserted again.
 *
 * Applying a profile replaces every permission flag for that user and clinic.
 * It does not change `users.role`. Recovery on boot keeps an existing row,
 * so a later restart does not put the role defaults back.
 */

type PrasDb = Kysely<any>;

export class PrasSetupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "PrasSetupError";
  }
}

/** Thrown inside a transaction so the write is rolled back. */
class PrasDryRun extends Error {
  readonly result: unknown;
  constructor(result: unknown) {
    super("PRAS dry run");
    this.name = "PrasDryRun";
    this.result = result;
  }
}

export type PrasDepartmentChange = {
  id: string;
  code: string;
};

export type PrasSeedResult = {
  clinicId: string;
  dryRun: boolean;
  created: PrasDepartmentChange[];
  updated: PrasDepartmentChange[];
  revived: PrasDepartmentChange[];
};

export type ApplyPrasProfileResult = {
  profileId: string;
  label: string;
  userId: string;
  clinicId: string;
  dryRun: boolean;
  created: boolean;
  previous: PrasPermissionFlags | null;
  permissions: PrasPermissionFlags;
};

const deleted = (value: boolean | null | undefined): boolean => value === true;

async function lockClinic(
  db: PrasDb,
  clinicId: string,
): Promise<void> {
  const clinic = await db
    .selectFrom("clinics")
    .select(["id", "is_deleted"])
    .where("id", "=", clinicId)
    .forUpdate()
    .executeTakeFirst();

  if (!clinic || deleted(clinic.is_deleted)) {
    throw new PrasSetupError(`Clinic ${clinicId} was not found.`);
  }
}

async function departmentSnapshots(
  db: PrasDb,
  clinicId: string,
): Promise<Array<DepartmentSnapshot & { metadata: unknown }>> {
  const rows = await db
    .selectFrom("clinic_departments")
    .select(["id", "code", "is_deleted", "metadata"])
    .where("clinic_id", "=", clinicId)
    .orderBy("created_at", "asc")
    .orderBy("id", "asc")
    .execute();

  return rows.map((row) => ({
    id: row.id,
    code: row.code,
    is_deleted: deleted(row.is_deleted),
    metadata: row.metadata,
  }));
}

function changeFor(step: DepartmentPlanStep, id: string): PrasDepartmentChange {
  return { id, code: step.department.code };
}

async function writeDepartment(
  db: PrasDb,
  clinicId: string,
  step: DepartmentPlanStep,
  metadata: unknown,
): Promise<PrasDepartmentChange> {
  const department = step.department;
  const merged = mergePrasMetadata(metadata, department);
  const fields = {
    name: prasLabel(department.name),
    code: department.code,
    description: prasLabel(department.description),
    status: "active",
    can_dispense_medications: department.can_dispense_medications,
    can_perform_labs: department.can_perform_labs,
    can_perform_imaging: department.can_perform_imaging,
    metadata: sql`${JSON.stringify(merged)}::jsonb`,
    is_deleted: false,
    deleted_at: null,
    updated_at: sql`now()`,
    last_modified: sql`now()`,
  };

  if (step.action === "create") {
    const id = uuidV1();
    await db
      .insertInto("clinic_departments")
      .values({
        ...fields,
        id,
        clinic_id: clinicId,
        additional_capabilities: sql`${JSON.stringify([])}::jsonb`,
        created_at: sql`now()`,
        server_created_at: sql`now()`,
      })
      .execute();
    return changeFor(step, id);
  }

  const id = step.id;
  if (!id) {
    throw new PrasSetupError(
      `PRAS department ${department.code} is missing an id to update.`,
    );
  }

  await db
    .updateTable("clinic_departments")
    .set(fields)
    .where("id", "=", id)
    .where("clinic_id", "=", clinicId)
    .execute();

  return changeFor(step, id);
}

async function seedInTransaction(
  db: PrasDb,
  clinicId: string,
): Promise<Omit<PrasSeedResult, "dryRun">> {
  await lockClinic(db, clinicId);
  const snapshots = await departmentSnapshots(db, clinicId);
  const plan = planPrasDepartments(snapshots);
  const metadataById = new Map(snapshots.map((row) => [row.id, row.metadata]));

  const created: PrasDepartmentChange[] = [];
  const updated: PrasDepartmentChange[] = [];
  const revived: PrasDepartmentChange[] = [];

  for (const step of plan) {
    const change = await writeDepartment(
      db,
      clinicId,
      step,
      step.id ? metadataById.get(step.id) : {},
    );
    if (step.action === "create") created.push(change);
    else if (step.action === "revive") revived.push(change);
    else updated.push(change);
  }

  return { clinicId, created, updated, revived };
}

function unwrapDryRun<T>(error: unknown): T | null {
  if (error instanceof PrasDryRun) return error.result as T;
  if (error instanceof Error && error.cause instanceof PrasDryRun) {
    return error.cause.result as T;
  }
  return null;
}

export async function seedPrasDepartments(
  db: PrasDb,
  clinicId: string,
  options?: { dryRun?: boolean },
): Promise<PrasSeedResult> {
  try {
    const result = await db.transaction().execute(async (trx) => {
      const written = await seedInTransaction(trx, clinicId);
      if (options?.dryRun) throw new PrasDryRun(written);
      return written;
    });
    return { ...result, dryRun: false };
  } catch (error) {
    const rolledBack = unwrapDryRun<Omit<PrasSeedResult, "dryRun">>(error);
    if (rolledBack) return { ...rolledBack, dryRun: true };
    throw error;
  }
}

function flagsFromRow(row: object | undefined): PrasPermissionFlags | null {
  if (!row) return null;
  const record = row as Record<string, unknown>;
  const flags = {} as PrasPermissionFlags;
  for (const key of PRAS_PERMISSION_KEYS) {
    flags[key] = record[key] === true;
  }
  return flags;
}

async function applyInTransaction(
  db: PrasDb,
  input: {
    userId: string;
    clinicId: string;
    profileId: string;
    actorId: string;
  },
): Promise<Omit<ApplyPrasProfileResult, "dryRun">> {
  await lockClinic(db, input.clinicId);

  const profile = (() => {
    try {
      return profileById(input.profileId);
    } catch (error) {
      throw new PrasSetupError(
        error instanceof Error ? error.message : "Unknown PRAS profile.",
      );
    }
  })();
  const permissions = permissionsForProfile(profile.id);

  const userIds = [...new Set([input.userId, input.actorId])];
  const users = await db
    .selectFrom("users")
    .select(["id", "is_deleted"])
    .where("id", "in", userIds)
    .execute();
  const live = new Set(
    users.filter((user) => !deleted(user.is_deleted)).map((user) => user.id),
  );
  if (!live.has(input.userId)) {
    throw new PrasSetupError(`User ${input.userId} was not found.`);
  }
  if (!live.has(input.actorId)) {
    throw new PrasSetupError(`Actor ${input.actorId} was not found.`);
  }

  const existing = await db
    .selectFrom("user_clinic_permissions")
    .selectAll()
    .where("user_id", "=", input.userId)
    .where("clinic_id", "=", input.clinicId)
    .forUpdate()
    .executeTakeFirst();

  const flagValues = Object.fromEntries(
    PRAS_PERMISSION_KEYS.map((key) => [key, permissions[key]]),
  ) as PrasPermissionFlags;

  await db
    .insertInto("user_clinic_permissions")
    .values({
      user_id: input.userId,
      clinic_id: input.clinicId,
      ...flagValues,
      created_by: input.actorId,
      last_modified_by: input.actorId,
      created_at: sql`now()`,
      updated_at: sql`now()`,
    })
    .onConflict((oc) =>
      oc.columns(["user_id", "clinic_id"]).doUpdateSet({
        ...flagValues,
        last_modified_by: input.actorId,
        updated_at: sql`now()`,
      }),
    )
    .execute();

  return {
    profileId: profile.id,
    label: prasLabel(profile.label),
    userId: input.userId,
    clinicId: input.clinicId,
    created: !existing,
    previous: flagsFromRow(existing),
    permissions,
  };
}

export async function applyPrasProfile(
  db: PrasDb,
  input: {
    userId: string;
    clinicId: string;
    profileId: string;
    actorId: string;
  },
  options?: { dryRun?: boolean },
): Promise<ApplyPrasProfileResult> {
  try {
    const result = await db.transaction().execute(async (trx) => {
      const written = await applyInTransaction(trx, input);
      if (options?.dryRun) throw new PrasDryRun(written);
      return written;
    });
    return { ...result, dryRun: false };
  } catch (error) {
    const rolledBack =
      unwrapDryRun<Omit<ApplyPrasProfileResult, "dryRun">>(error);
    if (rolledBack) return { ...rolledBack, dryRun: true };
    throw error;
  }
}

export function permissionChanges(
  previous: PrasPermissionFlags | null,
  next: PrasPermissionFlags,
): Partial<Record<PrasPermissionKey, { old: boolean | null; new: boolean }>> {
  const changes: Partial<
    Record<PrasPermissionKey, { old: boolean | null; new: boolean }>
  > = {};
  for (const key of PRAS_PERMISSION_KEYS) {
    const oldValue = previous ? previous[key] : null;
    if (oldValue !== next[key]) {
      changes[key] = { old: oldValue, new: next[key] };
    }
  }
  return changes;
}
