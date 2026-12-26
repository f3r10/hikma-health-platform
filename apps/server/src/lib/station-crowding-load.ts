import db, { type Database } from "@/db";
import {
  type TriageSpecialtyLoad,
  isMedicalCareDepartment,
  isSpecialtyCrowded,
} from "@/lib/station-crowding";
import { parseOnDutyMap } from "@/lib/station-duty";
import {
  type StationDb,
  getSpecialtyQueue,
  getStationHub,
} from "@/lib/station-flow";
import { specialtyRoutingBlocked } from "@/lib/station-triage-rules";
import {
  clinicHasAnyAreaAssignments,
  filterOnDutyUserIds,
  parseAssignedUserIds,
} from "@/lib/user-area-assignment";
import type { Kysely } from "kysely";

type CrowdingDb = Kysely<Database>;

/**
 * Live waiting / on-duty loads for Enfermería / Triaje specialty chips.
 *
 * Waiting counts reuse the specialty queue's today / active-brigade
 * definition (`getSpecialtyQueue`). On-duty counts read
 * `clinic_departments.metadata.station_on_duty` and apply the brigade-wide
 * assignment scoping from PR #19 so stale unassigned on-duty entries do
 * not inflate `onDutyCount`.
 */

export function effectiveOnDutyCount(
  metadata: unknown,
  brigadeHasAssignments: boolean,
): number {
  const onDuty = parseOnDutyMap(metadata);
  return filterOnDutyUserIds(
    Object.keys(onDuty),
    metadata,
    brigadeHasAssignments,
  ).length;
}

export async function getTriageSpecialtyLoads(
  clinicId: string,
  database: StationDb | CrowdingDb = db,
): Promise<TriageSpecialtyLoad[]> {
  const hub = await getStationHub(clinicId, database);
  const brigadeHasAssignments = await clinicHasAnyAreaAssignments(
    clinicId,
    database,
  );
  const rows = await database
    .selectFrom("clinic_departments")
    .select(["id", "metadata"])
    .where("clinic_id", "=", clinicId)
    .where("is_deleted", "=", false)
    .execute();
  const metadataById = new Map(rows.map((row) => [row.id, row.metadata]));

  const loads: TriageSpecialtyLoad[] = [];
  for (const specialty of hub.specialties) {
    const queue = await getSpecialtyQueue(clinicId, specialty.id, database);
    const waitingCount = queue.waiting.length;
    const metadata = metadataById.get(specialty.id);
    const onDutyCount = effectiveOnDutyCount(metadata, brigadeHasAssignments);
    const assignedStaffCount = parseAssignedUserIds(metadata).length;
    loads.push({
      id: specialty.id,
      name: specialty.name,
      code: specialty.code,
      waitingCount,
      onDutyCount,
      crowded: isSpecialtyCrowded(waitingCount, onDutyCount),
      isMedicalCare: isMedicalCareDepartment(specialty),
      assignedStaffCount,
      unstaffed: specialtyRoutingBlocked({
        brigadeHasAssignments,
        assignedStaffCount,
      }),
    });
  }
  return loads;
}
