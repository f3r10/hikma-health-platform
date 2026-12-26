import db, { type Database } from "@/db";
import { asMetadataRecord } from "@/lib/pras/catalog";
import {
  canToggleSpecialtyDuty,
  clinicHasAnyAreaAssignments,
  filterOnDutyUserIds,
  parseAssignedUserIds,
} from "@/lib/user-area-assignment";
import { type Kysely, sql } from "kysely";

type StationDb = Kysely<Database>;

/**
 * Multi-doctor duty and assignment for a specialty station.
 *
 * On-duty state lives in `clinic_departments.metadata.station_on_duty`.
 * `/api/v2/sync` already sends `clinic_departments` with `selectAll()`, so
 * the existing JSONB `metadata` column rides along with no schema change.
 * Mobile stores `metadata` as a JSON object and ignores unknown keys.
 * Devices do not push `clinic_departments` (`ENTITIES_TO_PULL_FROM_MOBILE`
 * omits the table), so a phone cannot overwrite duty state. PRAS reseeds
 * merge metadata and keep unrelated keys.
 */

export const STATION_ON_DUTY_METADATA_KEY = "station_on_duty";

export const CLINICAL_DUTY_ROLES = ["provider", "admin", "super_admin"] as const;

export type OnDutyEntry = {
  since: string;
};

export type OnDutyMap = Record<string, OnDutyEntry>;

export type DutyDoctor = {
  userId: string;
  name: string;
  since: string;
  waitingCount: number;
};

export type BrigadeProvider = {
  userId: string;
  name: string;
};

export type LeastLoadedCandidate = {
  userId: string;
  since: string;
  waitingCount: number;
};

const WAITING_APPOINTMENT_STATUSES = new Set(["pending", "checked_in"]);
const WAITING_DEPARTMENT_STATUSES = new Set([
  "pending",
  "checked_in",
  "in_progress",
]);

export function parseOnDutyMap(metadata: unknown): OnDutyMap {
  const record = asMetadataRecord(metadata);
  const raw = record[STATION_ON_DUTY_METADATA_KEY];
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return {};
  }

  const result: OnDutyMap = {};
  for (const [userId, value] of Object.entries(raw as Record<string, unknown>)) {
    if (!userId) continue;
    if (typeof value === "string" && value.length > 0) {
      result[userId] = { since: value };
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      const since = (value as { since?: unknown }).since;
      if (typeof since === "string" && since.length > 0) {
        result[userId] = { since };
      }
    }
  }
  return result;
}

export function mergeOnDutyMetadata(
  metadata: unknown,
  onDuty: OnDutyMap,
): Record<string, unknown> {
  const next = asMetadataRecord(metadata);
  if (Object.keys(onDuty).length === 0) {
    delete next[STATION_ON_DUTY_METADATA_KEY];
    return next;
  }
  next[STATION_ON_DUTY_METADATA_KEY] = onDuty;
  return next;
}

/**
 * Fewest waiting patients wins. Ties go to the earliest on-duty timestamp,
 * then the user id, so two concurrent queues stay deterministic.
 */
export function pickLeastLoadedDoctor(
  candidates: LeastLoadedCandidate[],
): string | null {
  if (candidates.length === 0) return null;
  const ranked = [...candidates].sort((left, right) => {
    if (left.waitingCount !== right.waitingCount) {
      return left.waitingCount - right.waitingCount;
    }
    if (left.since !== right.since) {
      return left.since < right.since ? -1 : 1;
    }
    return left.userId < right.userId ? -1 : left.userId > right.userId ? 1 : 0;
  });
  return ranked[0]?.userId ?? null;
}

function parseDepartments(
  value: unknown,
): Array<{ id: string; status: string }> {
  const raw =
    typeof value === "string"
      ? (() => {
          try {
            return JSON.parse(value);
          } catch {
            return [];
          }
        })()
      : value;
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry) => entry && typeof entry === "object")
    .map((entry) => {
      const row = entry as Record<string, unknown>;
      return {
        id: String(row.id ?? ""),
        status: String(row.status ?? "pending"),
      };
    })
    .filter((entry) => entry.id.length > 0);
}

function appointmentTouchesDepartment(
  departments: Array<{ id: string; status: string }>,
  departmentId: string,
): { status: string } | undefined {
  return departments.find((entry) => entry.id === departmentId);
}

function isWaitingAppointment(
  status: string,
  department: { status: string } | undefined,
): boolean {
  if (!department) return false;
  if (status === "completed" || status === "cancelled") return false;
  if (department.status === "completed" || department.status === "cancelled") {
    return false;
  }
  return (
    WAITING_APPOINTMENT_STATUSES.has(status) ||
    WAITING_DEPARTMENT_STATUSES.has(department.status)
  );
}

async function loadDepartmentForDuty(
  database: StationDb,
  clinicId: string,
  departmentId: string,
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
      "can_dispense_medications",
      "metadata",
    ])
    .where("id", "=", departmentId)
    .where("clinic_id", "=", clinicId);

  if (lock) {
    query = query.forUpdate();
  }

  const row = await query.executeTakeFirst();
  if (!row || row.is_deleted || row.status !== "active") {
    throw new Error("Specialty is not available for this brigade");
  }
  return row;
}

async function writeOnDutyMap(
  database: StationDb,
  departmentId: string,
  clinicId: string,
  metadata: unknown,
  onDuty: OnDutyMap,
): Promise<void> {
  await database
    .updateTable("clinic_departments")
    .set({
      metadata: sql`${JSON.stringify(mergeOnDutyMetadata(metadata, onDuty))}::jsonb`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
    })
    .where("id", "=", departmentId)
    .where("clinic_id", "=", clinicId)
    .execute();
}

export async function countWaitingByProvider(
  clinicId: string,
  departmentId: string,
  database: StationDb = db,
): Promise<Record<string, number>> {
  const appointments = await database
    .selectFrom("appointments")
    .select(["provider_id", "status", "departments"])
    .where("clinic_id", "=", clinicId)
    .where("is_deleted", "=", false)
    .where(sql<boolean>`timestamp >= date_trunc('day', now())`)
    .where(
      sql<boolean>`timestamp < date_trunc('day', now()) + interval '1 day'`,
    )
    .execute();

  const counts: Record<string, number> = {};
  for (const appointment of appointments) {
    const entry = appointmentTouchesDepartment(
      parseDepartments(appointment.departments),
      departmentId,
    );
    if (!isWaitingAppointment(appointment.status, entry)) continue;
    if (!appointment.provider_id) continue;
    counts[appointment.provider_id] = (counts[appointment.provider_id] ?? 0) + 1;
  }
  return counts;
}

export async function listBrigadeProviders(
  clinicId: string,
  database: StationDb = db,
): Promise<BrigadeProvider[]> {
  const permissionUserIds = await database
    .selectFrom("user_clinic_permissions")
    .select("user_id")
    .where("clinic_id", "=", clinicId)
    .execute();
  const permitted = new Set(permissionUserIds.map((row) => row.user_id));

  const users = await database
    .selectFrom("users")
    .select(["id", "name", "role", "clinic_id", "is_deleted"])
    .where("role", "in", [...CLINICAL_DUTY_ROLES])
    .execute();

  return users
    .filter((user) => user.is_deleted !== true)
    .filter(
      (user) => user.clinic_id === clinicId || permitted.has(user.id),
    )
    .map((user) => ({
      userId: user.id,
      name: user.name?.trim() || user.id,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

async function userNamesById(
  userIds: string[],
  database: StationDb,
): Promise<Map<string, string>> {
  if (userIds.length === 0) return new Map();
  const rows = await database
    .selectFrom("users")
    .select(["id", "name"])
    .where("id", "in", userIds)
    .execute();
  return new Map(rows.map((row) => [row.id, row.name?.trim() || row.id]));
}

async function providersByIds(
  userIds: string[],
  database: StationDb,
): Promise<BrigadeProvider[]> {
  if (userIds.length === 0) return [];
  const names = await userNamesById(userIds, database);
  return userIds
    .map((userId) => ({
      userId,
      name: names.get(userId) ?? userId,
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}

export async function listSpecialtyReassignCandidates(
  input: {
    clinicId: string;
    departmentId: string;
    currentProviderId?: string | null;
  },
  database: StationDb = db,
): Promise<BrigadeProvider[]> {
  let department;
  try {
    department = await loadDepartmentForDuty(
      database,
      input.clinicId,
      input.departmentId,
      false,
    );
  } catch {
    return listBrigadeProviders(input.clinicId, database);
  }

  const assignedIds = parseAssignedUserIds(department.metadata);
  const brigadeHasAssignments = await clinicHasAnyAreaAssignments(
    input.clinicId,
    database,
  );
  const candidates = brigadeHasAssignments
    ? await providersByIds(assignedIds, database)
    : await listBrigadeProviders(input.clinicId, database);

  if (
    input.currentProviderId &&
    !candidates.some((provider) => provider.userId === input.currentProviderId)
  ) {
    const names = await userNamesById([input.currentProviderId], database);
    candidates.unshift({
      userId: input.currentProviderId,
      name: names.get(input.currentProviderId) ?? input.currentProviderId,
    });
  }

  return candidates;
}

export async function getSpecialtyDutyState(
  input: {
    clinicId: string;
    departmentId: string;
    currentUserId?: string | null;
  },
  database: StationDb = db,
): Promise<{
  onDutyDoctors: DutyDoctor[];
  brigadeProviders: BrigadeProvider[];
  reassignCandidates: BrigadeProvider[];
  currentUserOnDuty: boolean;
  currentUserAssigned: boolean;
  currentUserCanToggleDuty: boolean;
  specialtyHasAssignments: boolean;
  brigadeHasAssignments: boolean;
}> {
  let department;
  try {
    department = await loadDepartmentForDuty(
      database,
      input.clinicId,
      input.departmentId,
      false,
    );
  } catch {
    const brigadeProviders = await listBrigadeProviders(
      input.clinicId,
      database,
    );
    return {
      onDutyDoctors: [],
      brigadeProviders,
      reassignCandidates: brigadeProviders,
      currentUserOnDuty: false,
      currentUserAssigned: false,
      currentUserCanToggleDuty: false,
      specialtyHasAssignments: false,
      brigadeHasAssignments: false,
    };
  }
  const onDuty = parseOnDutyMap(department.metadata);
  const assignedIds = parseAssignedUserIds(department.metadata);
  const specialtyHasAssignments = assignedIds.length > 0;
  const brigadeHasAssignments = await clinicHasAnyAreaAssignments(
    input.clinicId,
    database,
  );
  const eligibleOnDutyIds = filterOnDutyUserIds(
    Object.keys(onDuty),
    department.metadata,
    brigadeHasAssignments,
  );
  const waiting = await countWaitingByProvider(
    input.clinicId,
    input.departmentId,
    database,
  );
  const names = await userNamesById(
    [
      ...Object.keys(onDuty),
      ...assignedIds,
      ...(input.currentUserId ? [input.currentUserId] : []),
    ],
    database,
  );
  const brigadeProviders = await listBrigadeProviders(input.clinicId, database);
  if (
    input.currentUserId &&
    !brigadeProviders.some((provider) => provider.userId === input.currentUserId)
  ) {
    brigadeProviders.unshift({
      userId: input.currentUserId,
      name: names.get(input.currentUserId) ?? input.currentUserId,
    });
  }

  const reassignCandidates = brigadeHasAssignments
    ? await providersByIds(assignedIds, database)
    : brigadeProviders;

  const onDutyDoctors = eligibleOnDutyIds
    .map((userId) => ({
      userId,
      name: names.get(userId) ?? userId,
      since: onDuty[userId]?.since ?? "",
      waitingCount: waiting[userId] ?? 0,
    }))
    .sort((left, right) => {
      if (left.since !== right.since) {
        return left.since < right.since ? -1 : 1;
      }
      return left.userId < right.userId ? -1 : 1;
    });

  const currentUserOnDuty = Boolean(
    input.currentUserId && onDuty[input.currentUserId],
  );
  const currentUserAssigned = Boolean(
    input.currentUserId && assignedIds.includes(input.currentUserId),
  );

  return {
    onDutyDoctors,
    brigadeProviders,
    reassignCandidates,
    currentUserOnDuty,
    currentUserAssigned,
    currentUserCanToggleDuty: input.currentUserId
      ? canToggleSpecialtyDuty({
          metadata: department.metadata,
          userId: input.currentUserId,
          turningOn: !currentUserOnDuty,
          currentlyOnDuty: currentUserOnDuty,
          brigadeHasAssignments,
        })
      : false,
    specialtyHasAssignments,
    brigadeHasAssignments,
  };
}

export async function setDoctorOnDuty(
  input: {
    clinicId: string;
    departmentId: string;
    userId: string;
    onDuty: boolean;
  },
  database: StationDb = db,
): Promise<{ onDuty: boolean; since: string | null }> {
  return database.transaction().execute(async (trx) => {
    const department = await loadDepartmentForDuty(
      trx,
      input.clinicId,
      input.departmentId,
      true,
    );
    const onDuty = parseOnDutyMap(department.metadata);
    const existing = onDuty[input.userId];
    const currentlyOnDuty = Boolean(existing);
    const brigadeHasAssignments = await clinicHasAnyAreaAssignments(
      input.clinicId,
      trx,
    );

    if (
      !canToggleSpecialtyDuty({
        metadata: department.metadata,
        userId: input.userId,
        turningOn: input.onDuty,
        currentlyOnDuty,
        brigadeHasAssignments,
      })
    ) {
      throw new Error(
        "Only users assigned to this specialty can go on duty here",
      );
    }

    if (brigadeHasAssignments) {
      for (const userId of Object.keys(onDuty)) {
        if (
          !filterOnDutyUserIds(
            [userId],
            department.metadata,
            brigadeHasAssignments,
          ).includes(userId)
        ) {
          delete onDuty[userId];
        }
      }
    }

    if (input.onDuty) {
      if (!existing) {
        onDuty[input.userId] = { since: new Date().toISOString() };
      }
    } else {
      delete onDuty[input.userId];
    }

    await writeOnDutyMap(
      trx,
      input.departmentId,
      input.clinicId,
      department.metadata,
      onDuty,
    );

    const entry = onDuty[input.userId];
    return { onDuty: Boolean(entry), since: entry?.since ?? null };
  });
}

export async function pickLeastLoadedOnDutyProvider(
  clinicId: string,
  departmentId: string,
  database: StationDb = db,
): Promise<string | null> {
  const department = await loadDepartmentForDuty(
    database,
    clinicId,
    departmentId,
    true,
  );
  const onDuty = parseOnDutyMap(department.metadata);
  const brigadeHasAssignments = await clinicHasAnyAreaAssignments(
    clinicId,
    database,
  );
  const userIds = filterOnDutyUserIds(
    Object.keys(onDuty),
    department.metadata,
    brigadeHasAssignments,
  );
  if (userIds.length === 0) return null;

  const waiting = await countWaitingByProvider(
    clinicId,
    departmentId,
    database,
  );
  return pickLeastLoadedDoctor(
    userIds.map((userId) => ({
      userId,
      since: onDuty[userId]?.since ?? "",
      waitingCount: waiting[userId] ?? 0,
    })),
  );
}

async function loadWaitingSpecialtyAppointment(
  database: StationDb,
  input: {
    appointmentId: string;
    clinicId: string;
    departmentId: string;
  },
) {
  const appointment = await database
    .selectFrom("appointments")
    .selectAll()
    .where("id", "=", input.appointmentId)
    .where("clinic_id", "=", input.clinicId)
    .where("is_deleted", "=", false)
    .executeTakeFirst();

  if (!appointment) {
    throw new Error("Appointment not found");
  }

  const entry = appointmentTouchesDepartment(
    parseDepartments(appointment.departments),
    input.departmentId,
  );
  if (!entry) {
    throw new Error("Appointment is not queued for this specialty");
  }
  if (!isWaitingAppointment(appointment.status, entry)) {
    throw new Error("Appointment is not waiting in this specialty");
  }
  return appointment;
}

async function setAppointmentProvider(
  database: StationDb,
  appointmentId: string,
  providerId: string | null,
): Promise<void> {
  await database
    .updateTable("appointments")
    .set({
      provider_id: providerId,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
    })
    .where("id", "=", appointmentId)
    .execute();
}

export async function claimSpecialtyAppointment(
  input: {
    appointmentId: string;
    clinicId: string;
    departmentId: string;
    userId: string;
  },
  database: StationDb = db,
): Promise<{ appointmentId: string; providerId: string }> {
  await loadWaitingSpecialtyAppointment(database, input);
  await setAppointmentProvider(database, input.appointmentId, input.userId);
  return { appointmentId: input.appointmentId, providerId: input.userId };
}

export async function reassignSpecialtyAppointment(
  input: {
    appointmentId: string;
    clinicId: string;
    departmentId: string;
    providerId: string | null;
  },
  database: StationDb = db,
): Promise<{ appointmentId: string; providerId: string | null }> {
  await loadWaitingSpecialtyAppointment(database, input);

  if (input.providerId) {
    const providers = await listBrigadeProviders(input.clinicId, database);
    const department = await loadDepartmentForDuty(
      database,
      input.clinicId,
      input.departmentId,
      false,
    );
    const onDuty = parseOnDutyMap(department.metadata);
    const inBrigade = providers.some(
      (provider) => provider.userId === input.providerId,
    );
    const isOnDuty = Boolean(onDuty[input.providerId]);
    if (!inBrigade && !isOnDuty) {
      const target = await database
        .selectFrom("users")
        .select(["id", "role", "is_deleted"])
        .where("id", "=", input.providerId)
        .executeTakeFirst();
      const clinicalTarget =
        Boolean(target) &&
        target?.is_deleted !== true &&
        CLINICAL_DUTY_ROLES.includes(
          target?.role as (typeof CLINICAL_DUTY_ROLES)[number],
        );
      if (!clinicalTarget) {
        throw new Error("Doctor is not available for this brigade specialty");
      }
    }
  }

  await setAppointmentProvider(
    database,
    input.appointmentId,
    input.providerId,
  );
  return {
    appointmentId: input.appointmentId,
    providerId: input.providerId,
  };
}
