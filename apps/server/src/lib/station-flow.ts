import db, { type Database } from "@/db";
import { normalizeDepartmentCode } from "@/lib/pras/catalog";
import { pickLeastLoadedOnDutyProvider } from "@/lib/station-duty";
import {
  TRIAGE_UNSTAFFED_SPECIALTY_ERROR,
  TRIAGE_VITALS_REQUIRED_ERROR,
  assertCompleteStationTriageVitals,
  specialtyRoutingBlocked,
  stationVitalsHaveAnyValue,
} from "@/lib/station-triage-rules";
import {
  clinicHasAnyAreaAssignments,
  getUserAssignedDepartmentIds,
  listAssignedUsersForDepartment,
} from "@/lib/user-area-assignment";
import { type Kysely, sql } from "kysely";
import { v1 as uuidV1 } from "uuid";

/**
 * Brigade station flow on the existing visits / patient_vitals / appointments
 * tables. No schema changes: each specialty gets its own walk-in appointment
 * row that shares `current_visit_id`, so offline doctors in Slice B cannot
 * overwrite each other's department status.
 */

export type StationDb = Kysely<Database>;

export type StationDepartment = {
  id: string;
  clinic_id: string;
  name: string;
  code: string | null;
  can_dispense_medications: boolean;
  status?: string;
  is_deleted?: boolean;
};

export type StationCardKind = "triage" | "specialty" | "pharmacy";

export type StationCard = {
  kind: StationCardKind;
  id: string;
  departmentId: string | null;
  name: string;
  waitingCount: number;
  assigned: boolean;
};

export type AppointmentDepartmentEntry = {
  id: string;
  name: string;
  status: "pending" | "in_progress" | "completed" | "checked_in" | "cancelled";
  seen_at: string | null;
  seen_by: string | null;
};

export type StationQueueItem = {
  appointmentId: string;
  patientId: string;
  visitId: string;
  givenName: string | null;
  surname: string | null;
  timestamp: string;
  status: string;
  departmentStatus: string;
  seenAt: string | null;
  seenBy: string | null;
  providerId: string | null;
  providerName: string | null;
};

export type PharmacyQueueItem = {
  prescriptionId: string;
  patientId: string;
  givenName: string | null;
  surname: string | null;
  status: string;
  prescribedAt: string;
};

export type RemainingVisitArea = {
  kind: "specialty" | "pharmacy";
  departmentId: string | null;
  name: string;
};

export type CompleteSpecialtyResult = StationQueueItem & {
  remainingAreas: RemainingVisitArea[];
};

export type StationVitalsInput = {
  systolic_bp?: number | null;
  diastolic_bp?: number | null;
  bp_position?: string | null;
  height_cm?: number | null;
  weight_kg?: number | null;
  heart_rate?: number | null;
  pulse_rate?: number | null;
  oxygen_saturation?: number | null;
  respiratory_rate?: number | null;
  temperature_celsius?: number | null;
  pain_level?: number | null;
};

export type QuickRegisterInput = {
  clinicId: string;
  givenName: string;
  surname: string;
  dateOfBirth?: string | null;
  sex?: string | null;
  phone?: string | null;
  recordedByUserId: string;
};

const WAITING_APPOINTMENT_STATUSES = new Set(["pending", "checked_in"]);
const WAITING_DEPARTMENT_STATUSES = new Set([
  "pending",
  "checked_in",
  "in_progress",
]);

const NURSING_NAME =
  /enfermer[ií]a|nursing|triaje|triage/i;
const PHARMACY_NAME = /farmacia|pharmacy/i;

export function isNursingDepartment(department: StationDepartment): boolean {
  const code = normalizeDepartmentCode(department.code);
  if (code === "ENF") return true;
  return NURSING_NAME.test(department.name);
}

export function isPharmacyDepartment(department: StationDepartment): boolean {
  const code = normalizeDepartmentCode(department.code);
  if (code === "FAR") return true;
  if (department.can_dispense_medications) return true;
  return PHARMACY_NAME.test(department.name);
}

export function isSpecialtyDepartment(department: StationDepartment): boolean {
  if (department.is_deleted) return false;
  if (department.status && department.status !== "active") return false;
  return !isNursingDepartment(department) && !isPharmacyDepartment(department);
}

export function specialtyDepartments(
  departments: StationDepartment[],
): StationDepartment[] {
  return departments.filter(isSpecialtyDepartment);
}

/**
 * Station cards for a brigade: nursing, every remaining active specialty,
 * then pharmacy. ENF / FAR / dispensing rows never produce a second card.
 */
export function buildStationCards(
  departments: StationDepartment[],
  waiting: {
    triage: number;
    pharmacy: number;
    byDepartmentId: Record<string, number>;
  },
  assignedDepartmentIds: Iterable<string> = [],
): StationCard[] {
  const assigned = new Set(assignedDepartmentIds);
  const specialties = specialtyDepartments(departments);
  const nursingAssigned = departments.some(
    (department) =>
      isNursingDepartment(department) && assigned.has(department.id),
  );
  const pharmacyAssigned = departments.some(
    (department) =>
      isPharmacyDepartment(department) && assigned.has(department.id),
  );
  return [
    {
      kind: "triage",
      id: "triage",
      departmentId: null,
      name: "triage",
      waitingCount: waiting.triage,
      assigned: nursingAssigned,
    },
    ...specialties.map((department) => ({
      kind: "specialty" as const,
      id: department.id,
      departmentId: department.id,
      name: department.name,
      waitingCount: waiting.byDepartmentId[department.id] ?? 0,
      assigned: assigned.has(department.id),
    })),
    {
      kind: "pharmacy",
      id: "pharmacy",
      departmentId: null,
      name: "pharmacy",
      waitingCount: waiting.pharmacy,
      assigned: pharmacyAssigned,
    },
  ];
}

export function parseAppointmentDepartments(
  value: unknown,
): AppointmentDepartmentEntry[] {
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
        name: String(row.name ?? ""),
        status: (row.status as AppointmentDepartmentEntry["status"]) ?? "pending",
        seen_at: row.seen_at == null ? null : String(row.seen_at),
        seen_by: row.seen_by == null ? null : String(row.seen_by),
      };
    })
    .filter((entry) => entry.id.length > 0);
}

function appointmentTouchesDepartment(
  departments: AppointmentDepartmentEntry[],
  departmentId: string,
): AppointmentDepartmentEntry | undefined {
  return departments.find((entry) => entry.id === departmentId);
}

function isWaitingAppointment(
  status: string,
  department: AppointmentDepartmentEntry | undefined,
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

function isAttendedAppointment(
  status: string,
  department: AppointmentDepartmentEntry | undefined,
): boolean {
  if (!department) return false;
  return status === "completed" || department.status === "completed";
}

async function loadActiveDepartments(
  database: StationDb,
  clinicId: string,
): Promise<StationDepartment[]> {
  const rows = await database
    .selectFrom("clinic_departments")
    .select([
      "id",
      "clinic_id",
      "name",
      "code",
      "can_dispense_medications",
      "status",
      "is_deleted",
    ])
    .where("clinic_id", "=", clinicId)
    .where("status", "=", "active")
    .where("is_deleted", "=", false)
    .orderBy("name", "asc")
    .execute();

  return rows.map((row) => ({
    id: row.id,
    clinic_id: row.clinic_id,
    name: row.name,
    code: row.code,
    can_dispense_medications: Boolean(row.can_dispense_medications),
    status: row.status,
    is_deleted: Boolean(row.is_deleted),
  }));
}

async function loadTodayAppointments(database: StationDb, clinicId: string) {
  return database
    .selectFrom("appointments")
    .innerJoin("patients", "patients.id", "appointments.patient_id")
    .select([
      "appointments.id as appointment_id",
      "appointments.patient_id",
      "appointments.current_visit_id",
      "appointments.timestamp",
      "appointments.status",
      "appointments.departments",
      "appointments.is_walk_in",
      "appointments.provider_id",
      "patients.given_name",
      "patients.surname",
    ])
    .where("appointments.clinic_id", "=", clinicId)
    .where("appointments.is_deleted", "=", false)
    .where(sql<boolean>`appointments.timestamp >= date_trunc('day', now())`)
    .where(
      sql<boolean>`appointments.timestamp < date_trunc('day', now()) + interval '1 day'`,
    )
    .orderBy("appointments.timestamp", "asc")
    .execute();
}

export async function getStationHub(
  clinicId: string,
  database: StationDb = db,
  userId?: string | null,
): Promise<{
  departments: StationDepartment[];
  specialties: StationDepartment[];
  cards: StationCard[];
  assignedDepartmentIds: string[];
}> {
  const departments = await loadActiveDepartments(database, clinicId);
  const specialties = specialtyDepartments(departments);
  const appointments = await loadTodayAppointments(database, clinicId);
  const assignedDepartmentIds = userId
    ? await getUserAssignedDepartmentIds(userId, clinicId, database)
    : [];

  const byDepartmentId: Record<string, number> = {};
  for (const specialty of specialties) {
    byDepartmentId[specialty.id] = 0;
  }

  for (const appointment of appointments) {
    const entries = parseAppointmentDepartments(appointment.departments);
    for (const specialty of specialties) {
      const entry = appointmentTouchesDepartment(entries, specialty.id);
      if (isWaitingAppointment(appointment.status, entry)) {
        byDepartmentId[specialty.id] += 1;
      }
    }
  }

  const triageWaiting = await countTriageWaiting(database, clinicId);
  const pharmacyWaiting = await countPharmacyWaiting(database, clinicId);

  return {
    departments,
    specialties,
    assignedDepartmentIds,
    cards: buildStationCards(
      departments,
      {
        triage: triageWaiting,
        pharmacy: pharmacyWaiting,
        byDepartmentId,
      },
      assignedDepartmentIds,
    ),
  };
}

async function countTriageWaiting(
  database: StationDb,
  clinicId: string,
): Promise<number> {
  const visits = await database
    .selectFrom("visits")
    .select(["id", "patient_id"])
    .where("clinic_id", "=", clinicId)
    .where("is_deleted", "=", false)
    .where(
      sql<boolean>`COALESCE(check_in_timestamp, created_at) >= date_trunc('day', now())`,
    )
    .where(
      sql<boolean>`COALESCE(check_in_timestamp, created_at) < date_trunc('day', now()) + interval '1 day'`,
    )
    .execute();

  if (visits.length === 0) return 0;

  const appointments = await loadTodayAppointments(database, clinicId);
  const routedVisitIds = new Set(
    appointments
      .filter((appointment) => appointment.is_walk_in)
      .map((appointment) => appointment.current_visit_id),
  );

  return visits.filter((visit) => !routedVisitIds.has(visit.id)).length;
}

async function countPharmacyWaiting(
  database: StationDb,
  clinicId: string,
): Promise<number> {
  const row = await database
    .selectFrom("prescriptions")
    .select(database.fn.countAll().as("count"))
    .where("pickup_clinic_id", "=", clinicId)
    .where("is_deleted", "=", false)
    .where("status", "=", "pending")
    .where(
      sql<boolean>`COALESCE(prescribed_at, created_at) >= date_trunc('day', now())`,
    )
    .where(
      sql<boolean>`COALESCE(prescribed_at, created_at) < date_trunc('day', now()) + interval '1 day'`,
    )
    .executeTakeFirst();

  return Number(row?.count ?? 0);
}

export async function findTodayVisit(
  clinicId: string,
  patientId: string,
  database: StationDb = db,
): Promise<string | null> {
  const visit = await database
    .selectFrom("visits")
    .select("id")
    .where("clinic_id", "=", clinicId)
    .where("patient_id", "=", patientId)
    .where("is_deleted", "=", false)
    .where(
      sql<boolean>`COALESCE(check_in_timestamp, created_at) >= date_trunc('day', now())`,
    )
    .where(
      sql<boolean>`COALESCE(check_in_timestamp, created_at) < date_trunc('day', now()) + interval '1 day'`,
    )
    .orderBy("created_at", "desc")
    .executeTakeFirst();

  return visit?.id ?? null;
}

export async function ensureTodayVisit(
  input: {
    clinicId: string;
    patientId: string;
    providerId: string;
    providerName: string;
  },
  database: StationDb = db,
): Promise<string> {
  const existing = await findTodayVisit(
    input.clinicId,
    input.patientId,
    database,
  );
  if (existing) return existing;

  const visitId = uuidV1();
  await database
    .insertInto("visits")
    .values({
      id: visitId,
      patient_id: input.patientId,
      clinic_id: input.clinicId,
      provider_id: input.providerId,
      provider_name: input.providerName,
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

  return visitId;
}

export async function recordStationVitals(
  input: {
    clinicId: string;
    patientId: string;
    visitId?: string | null;
    providerId: string;
    providerName: string;
    vitals: StationVitalsInput;
  },
  database: StationDb = db,
): Promise<{ visitId: string; vitalId: string }> {
  assertCompleteStationTriageVitals(input.vitals);

  const visitId =
    input.visitId && input.visitId.length > 0
      ? input.visitId
      : await ensureTodayVisit(
          {
            clinicId: input.clinicId,
            patientId: input.patientId,
            providerId: input.providerId,
            providerName: input.providerName,
          },
          database,
        );

  const height = input.vitals.height_cm ?? null;
  const weight = input.vitals.weight_kg ?? null;
  const bmi =
    height && weight && height > 0
      ? Number((weight / (height / 100) ** 2).toFixed(1))
      : null;

  const vitalId = uuidV1();
  await database
    .insertInto("patient_vitals")
    .values({
      id: vitalId,
      patient_id: input.patientId,
      visit_id: visitId,
      timestamp: sql`now()`,
      systolic_bp: input.vitals.systolic_bp ?? null,
      diastolic_bp: input.vitals.diastolic_bp ?? null,
      bp_position: input.vitals.bp_position ?? null,
      height_cm: height,
      weight_kg: weight,
      bmi,
      heart_rate: input.vitals.heart_rate ?? null,
      pulse_rate: input.vitals.pulse_rate ?? null,
      oxygen_saturation: input.vitals.oxygen_saturation ?? null,
      respiratory_rate: input.vitals.respiratory_rate ?? null,
      temperature_celsius: input.vitals.temperature_celsius ?? null,
      pain_level: input.vitals.pain_level ?? null,
      recorded_by_user_id: input.providerId,
      metadata: sql`'{}'::jsonb`,
      is_deleted: false,
      created_at: sql`now()`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
      server_created_at: sql`now()`,
      deleted_at: null,
    })
    .execute();

  return { visitId, vitalId };
}

export async function quickRegisterStationPatient(
  input: QuickRegisterInput,
  database: StationDb = db,
): Promise<{ patientId: string }> {
  const givenName = input.givenName.trim();
  const surname = input.surname.trim();
  if (!givenName || !surname) {
    throw new Error("given_name and surname are required");
  }

  const patientId = uuidV1();
  await database
    .insertInto("patients")
    .values({
      id: patientId,
      given_name: givenName,
      surname,
      date_of_birth: input.dateOfBirth
        ? sql`${input.dateOfBirth}::date`
        : null,
      sex: input.sex ?? null,
      phone: input.phone ?? null,
      primary_clinic_id: input.clinicId,
      last_modified_by: input.recordedByUserId,
      additional_data: sql`'{}'::jsonb`,
      metadata: sql`'{}'::jsonb`,
      is_deleted: false,
      created_at: sql`now()`,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
      server_created_at: sql`now()`,
      deleted_at: null,
    })
    .execute();

  return { patientId };
}

async function findPendingWalkIn(
  database: StationDb,
  input: {
    clinicId: string;
    patientId: string;
    visitId: string;
    departmentId: string;
  },
): Promise<string | null> {
  const rows = await database
    .selectFrom("appointments")
    .select(["id", "status", "departments", "patient_id", "current_visit_id"])
    .where("clinic_id", "=", input.clinicId)
    .where("is_deleted", "=", false)
    .where("is_walk_in", "=", true)
    .where((eb) =>
      eb.or([
        eb("patient_id", "=", input.patientId),
        eb("current_visit_id", "=", input.visitId),
      ]),
    )
    .where(sql<boolean>`timestamp >= date_trunc('day', now())`)
    .where(
      sql<boolean>`timestamp < date_trunc('day', now()) + interval '1 day'`,
    )
    .execute();

  for (const row of rows) {
    const entry = appointmentTouchesDepartment(
      parseAppointmentDepartments(row.departments),
      input.departmentId,
    );
    if (isWaitingAppointment(row.status, entry)) {
      return row.id;
    }
  }
  return null;
}

async function assertSpecialtiesHaveAssignedStaff(
  clinicId: string,
  departmentIds: string[],
  database: StationDb,
): Promise<void> {
  const brigadeHasAssignments = await clinicHasAnyAreaAssignments(
    clinicId,
    database,
  );
  if (!brigadeHasAssignments) return;

  for (const departmentId of departmentIds) {
    const assignedUserIds = await listAssignedUsersForDepartment(
      clinicId,
      departmentId,
      database,
    );
    if (
      specialtyRoutingBlocked({
        brigadeHasAssignments,
        assignedStaffCount: assignedUserIds.length,
      })
    ) {
      throw new Error(TRIAGE_UNSTAFFED_SPECIALTY_ERROR);
    }
  }
}

export async function sendPatientToSpecialties(
  input: {
    clinicId: string;
    patientId: string;
    departmentIds: string[];
    userId: string;
    providerName: string;
    visitId?: string | null;
    vitals?: StationVitalsInput | null;
  },
  database: StationDb = db,
): Promise<{
  visitId: string;
  createdAppointmentIds: string[];
  reusedAppointmentIds: string[];
  vitalId: string | null;
}> {
  const uniqueDepartmentIds = [...new Set(input.departmentIds.filter(Boolean))];
  if (uniqueDepartmentIds.length === 0) {
    throw new Error("Select at least one specialty");
  }

  const departments = await loadActiveDepartments(database, input.clinicId);
  const specialties = specialtyDepartments(departments);
  const specialtyById = new Map(specialties.map((row) => [row.id, row]));
  const selected = uniqueDepartmentIds.map((id) => {
    const department = specialtyById.get(id);
    if (!department) {
      throw new Error(`Specialty ${id} is not an active station department`);
    }
    return department;
  });

  await assertSpecialtiesHaveAssignedStaff(
    input.clinicId,
    selected.map((department) => department.id),
    database,
  );

  const visitId =
    input.visitId && input.visitId.length > 0
      ? input.visitId
      : await ensureTodayVisit(
          {
            clinicId: input.clinicId,
            patientId: input.patientId,
            providerId: input.userId,
            providerName: input.providerName,
          },
          database,
        );

  let vitalId: string | null = null;
  if (stationVitalsHaveAnyValue(input.vitals)) {
    assertCompleteStationTriageVitals(input.vitals);
    const recorded = await recordStationVitals(
      {
        clinicId: input.clinicId,
        patientId: input.patientId,
        visitId,
        providerId: input.userId,
        providerName: input.providerName,
        vitals: input.vitals ?? {},
      },
      database,
    );
    vitalId = recorded.vitalId;
  } else {
    const existingVitals = await getLatestStationVitals(
      input.patientId,
      visitId,
      database,
    );
    if (!existingVitals) {
      assertCompleteStationTriageVitals(input.vitals);
      throw new Error(TRIAGE_VITALS_REQUIRED_ERROR);
    }
  }

  const createdAppointmentIds: string[] = [];
  const reusedAppointmentIds: string[] = [];

  for (const department of selected) {
    const existingId = await findPendingWalkIn(database, {
      clinicId: input.clinicId,
      patientId: input.patientId,
      visitId,
      departmentId: department.id,
    });
    if (existingId) {
      reusedAppointmentIds.push(existingId);
      continue;
    }

    const appointmentId = uuidV1();
    const departmentsJson: AppointmentDepartmentEntry[] = [
      {
        id: department.id,
        name: department.name,
        status: "pending",
        seen_at: null,
        seen_by: null,
      },
    ];

    await database.transaction().execute(async (trx) => {
      const providerId = await pickLeastLoadedOnDutyProvider(
        input.clinicId,
        department.id,
        trx,
      );

      await trx
        .insertInto("appointments")
        .values({
          id: appointmentId,
          clinic_id: input.clinicId,
          patient_id: input.patientId,
          user_id: input.userId,
          provider_id: providerId,
          current_visit_id: visitId,
          fulfilled_visit_id: null,
          timestamp: sql`now()`,
          duration: 30,
          reason: "Walk-in",
          notes: "",
          status: "checked_in",
          departments: sql`${JSON.stringify(departmentsJson)}::jsonb`,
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
    });

    createdAppointmentIds.push(appointmentId);
  }

  return { visitId, createdAppointmentIds, reusedAppointmentIds, vitalId };
}

export async function getSpecialtyQueue(
  clinicId: string,
  departmentId: string,
  database: StationDb = db,
): Promise<{
  department: StationDepartment | null;
  waiting: StationQueueItem[];
  attended: StationQueueItem[];
}> {
  const departments = await loadActiveDepartments(database, clinicId);
  const department =
    departments.find((row) => row.id === departmentId) ??
    (await database
      .selectFrom("clinic_departments")
      .select([
        "id",
        "clinic_id",
        "name",
        "code",
        "can_dispense_medications",
        "status",
        "is_deleted",
      ])
      .where("id", "=", departmentId)
      .where("clinic_id", "=", clinicId)
      .executeTakeFirst()
      .then((row) =>
        row
          ? {
              id: row.id,
              clinic_id: row.clinic_id,
              name: row.name,
              code: row.code,
              can_dispense_medications: Boolean(row.can_dispense_medications),
              status: row.status,
              is_deleted: Boolean(row.is_deleted),
            }
          : null,
      ));

  const appointments = await loadTodayAppointments(database, clinicId);
  const providerIds = [
    ...new Set(
      appointments
        .map((appointment) => appointment.provider_id)
        .filter((id): id is string => Boolean(id)),
    ),
  ];
  const providerNames = new Map<string, string>();
  if (providerIds.length > 0) {
    const providers = await database
      .selectFrom("users")
      .select(["id", "name"])
      .where("id", "in", providerIds)
      .execute();
    for (const provider of providers) {
      providerNames.set(provider.id, provider.name?.trim() || provider.id);
    }
  }
  const waiting: StationQueueItem[] = [];
  const attended: StationQueueItem[] = [];

  for (const appointment of appointments) {
    const entry = appointmentTouchesDepartment(
      parseAppointmentDepartments(appointment.departments),
      departmentId,
    );
    if (!entry) continue;

    const item: StationQueueItem = {
      appointmentId: appointment.appointment_id,
      patientId: appointment.patient_id,
      visitId: appointment.current_visit_id,
      givenName: appointment.given_name,
      surname: appointment.surname,
      timestamp:
        appointment.timestamp instanceof Date
          ? appointment.timestamp.toISOString()
          : String(appointment.timestamp),
      status: appointment.status,
      departmentStatus: entry.status,
      seenAt: entry.seen_at,
      seenBy: entry.seen_by,
      providerId: appointment.provider_id,
      providerName: appointment.provider_id
        ? (providerNames.get(appointment.provider_id) ?? appointment.provider_id)
        : null,
    };

    if (isAttendedAppointment(appointment.status, entry)) {
      attended.push(item);
    } else if (isWaitingAppointment(appointment.status, entry)) {
      waiting.push(item);
    }
  }

  return { department, waiting, attended };
}

/**
 * Remaining stations for the same visit after one specialty is marked done.
 * Specialty rows use the active queue statuses from `isWaitingAppointment`.
 * A pending, non-deleted prescription on that visit adds pharmacy.
 */
export async function listRemainingVisitAreas(
  input: {
    clinicId: string;
    visitId: string;
    completedAppointmentId: string;
  },
  database: StationDb = db,
): Promise<RemainingVisitArea[]> {
  const appointments = await database
    .selectFrom("appointments")
    .select(["id", "status", "departments", "is_walk_in"])
    .where("clinic_id", "=", input.clinicId)
    .where("current_visit_id", "=", input.visitId)
    .where("is_deleted", "=", false)
    .where("id", "!=", input.completedAppointmentId)
    .orderBy("timestamp", "asc")
    .execute();

  const areas: RemainingVisitArea[] = [];
  const seenDepartmentIds = new Set<string>();

  for (const appointment of appointments) {
    if (!appointment.is_walk_in) continue;
    const entries = parseAppointmentDepartments(appointment.departments);
    for (const entry of entries) {
      if (!isWaitingAppointment(appointment.status, entry)) continue;
      if (seenDepartmentIds.has(entry.id)) continue;
      seenDepartmentIds.add(entry.id);
      areas.push({
        kind: "specialty",
        departmentId: entry.id,
        name: entry.name,
      });
    }
  }

  const pendingPrescription = await database
    .selectFrom("prescriptions")
    .select("id")
    .where("visit_id", "=", input.visitId)
    .where("is_deleted", "=", false)
    .where("status", "=", "pending")
    .executeTakeFirst();

  if (pendingPrescription) {
    areas.push({
      kind: "pharmacy",
      departmentId: null,
      name: "",
    });
  }

  return areas;
}

export async function completeSpecialtyAppointment(
  input: {
    appointmentId: string;
    clinicId: string;
    departmentId: string;
    seenByUserId: string;
  },
  database: StationDb = db,
): Promise<CompleteSpecialtyResult> {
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

  const entries = parseAppointmentDepartments(appointment.departments);
  const index = entries.findIndex((entry) => entry.id === input.departmentId);
  if (index < 0) {
    throw new Error("Appointment is not queued for this specialty");
  }

  const seenAt = new Date().toISOString();
  entries[index] = {
    ...entries[index],
    status: "completed",
    seen_at: seenAt,
    seen_by: input.seenByUserId,
  };

  await database
    .updateTable("appointments")
    .set({
      status: "completed",
      departments: sql`${JSON.stringify(entries)}::jsonb`,
      provider_id: input.seenByUserId,
      fulfilled_visit_id: appointment.current_visit_id,
      updated_at: sql`now()`,
      last_modified: sql`now()`,
    })
    .where("id", "=", input.appointmentId)
    .execute();

  const patient = await database
    .selectFrom("patients")
    .select(["given_name", "surname"])
    .where("id", "=", appointment.patient_id)
    .executeTakeFirst();

  const remainingAreas = await listRemainingVisitAreas(
    {
      clinicId: input.clinicId,
      visitId: appointment.current_visit_id,
      completedAppointmentId: appointment.id,
    },
    database,
  );

  return {
    appointmentId: appointment.id,
    patientId: appointment.patient_id,
    visitId: appointment.current_visit_id,
    givenName: patient?.given_name ?? null,
    surname: patient?.surname ?? null,
    timestamp:
      appointment.timestamp instanceof Date
        ? appointment.timestamp.toISOString()
        : String(appointment.timestamp),
    status: "completed",
    departmentStatus: "completed",
    seenAt,
    seenBy: input.seenByUserId,
    providerId: input.seenByUserId,
    providerName: null,
    remainingAreas,
  };
}

export async function getPharmacyQueue(
  clinicId: string,
  database: StationDb = db,
): Promise<PharmacyQueueItem[]> {
  const rows = await database
    .selectFrom("prescriptions")
    .innerJoin("patients", "patients.id", "prescriptions.patient_id")
    .select([
      "prescriptions.id as prescription_id",
      "prescriptions.patient_id",
      "prescriptions.status",
      "prescriptions.prescribed_at",
      "patients.given_name",
      "patients.surname",
    ])
    .where("prescriptions.pickup_clinic_id", "=", clinicId)
    .where("prescriptions.is_deleted", "=", false)
    .where("prescriptions.status", "=", "pending")
    .where(
      sql<boolean>`COALESCE(prescriptions.prescribed_at, prescriptions.created_at) >= date_trunc('day', now())`,
    )
    .where(
      sql<boolean>`COALESCE(prescriptions.prescribed_at, prescriptions.created_at) < date_trunc('day', now()) + interval '1 day'`,
    )
    .orderBy("prescriptions.prescribed_at", "asc")
    .execute();

  return rows.map((row) => ({
    prescriptionId: row.prescription_id,
    patientId: row.patient_id,
    givenName: row.given_name,
    surname: row.surname,
    status: row.status,
    prescribedAt:
      row.prescribed_at instanceof Date
        ? row.prescribed_at.toISOString()
        : String(row.prescribed_at),
  }));
}

export async function getLatestStationVitals(
  patientId: string,
  visitId: string | null,
  database: StationDb = db,
) {
  let query = database
    .selectFrom("patient_vitals")
    .selectAll()
    .where("patient_id", "=", patientId)
    .where("is_deleted", "=", false)
    .orderBy("timestamp", "desc");

  if (visitId) {
    query = query.where("visit_id", "=", visitId);
  }

  return (await query.executeTakeFirst()) ?? null;
}

export function resolveActiveClinicId(
  clinics: { id: string }[],
  requestedClinicId?: string | null,
  userClinicId?: string | null,
): string | null {
  if (clinics.length === 0) return null;
  if (
    requestedClinicId &&
    clinics.some((clinic) => clinic.id === requestedClinicId)
  ) {
    return requestedClinicId;
  }
  if (userClinicId && clinics.some((clinic) => clinic.id === userClinicId)) {
    return userClinicId;
  }
  return clinics[0]?.id ?? null;
}
