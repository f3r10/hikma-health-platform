import { describe, expect, it } from "vitest";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";
import {
  buildTriageCrowdingWarning,
  isMedicalCareDepartment,
  isSpecialtyCrowded,
  type TriageSpecialtyLoad,
} from "@/lib/station-crowding";
import { effectiveOnDutyCount } from "@/lib/station-crowding-load";
import {
  ASSIGNED_USER_IDS_METADATA_KEY,
} from "@/lib/user-area-assignment";
import { STATION_ON_DUTY_METADATA_KEY } from "@/lib/station-duty";

function load(
  partial: Partial<TriageSpecialtyLoad> & Pick<TriageSpecialtyLoad, "id" | "name">,
): TriageSpecialtyLoad {
  const waitingCount = partial.waitingCount ?? 0;
  const onDutyCount = partial.onDutyCount ?? 0;
  return {
    code: partial.code ?? null,
    waitingCount,
    onDutyCount,
    crowded: partial.crowded ?? isSpecialtyCrowded(waitingCount, onDutyCount),
    isMedicalCare: partial.isMedicalCare ?? false,
    assignedStaffCount: partial.assignedStaffCount ?? 0,
    unstaffed: partial.unstaffed ?? false,
    ...partial,
  };
}

describe("specialty crowding threshold", () => {
  it("treats 10 waiting as fine and 11 as crowded when nobody is on duty", () => {
    expect(isSpecialtyCrowded(10, 0)).toBe(false);
    expect(isSpecialtyCrowded(11, 0)).toBe(true);
  });

  it("treats 10 waiting as fine and 11 as crowded with one doctor on duty", () => {
    expect(isSpecialtyCrowded(10, 1)).toBe(false);
    expect(isSpecialtyCrowded(11, 1)).toBe(true);
  });

  it("uses a strict greater-than-10-per-doctor rule with two doctors on duty", () => {
    expect(isSpecialtyCrowded(12, 2)).toBe(false);
    expect(isSpecialtyCrowded(20, 2)).toBe(false);
    expect(isSpecialtyCrowded(21, 2)).toBe(true);
  });
});

describe("effective on-duty count", () => {
  it("ignores stale unassigned on-duty entries once the brigade has assignments", () => {
    const metadata = {
      [STATION_ON_DUTY_METADATA_KEY]: {
        "doc-assigned": { since: "2026-12-26T08:00:00.000Z" },
        "doc-stale": { since: "2026-12-26T07:00:00.000Z" },
      },
      [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-assigned"],
    };

    expect(effectiveOnDutyCount(metadata, false)).toBe(2);
    expect(effectiveOnDutyCount(metadata, true)).toBe(1);
  });
});

describe("triage crowding warning", () => {
  const nutrition = load({
    id: "nut",
    name: "Nutrición",
    code: "NUT",
    waitingCount: 11,
    onDutyCount: 1,
  });
  const medical = load({
    id: "med",
    name: "Atención médica",
    code: "MED",
    waitingCount: 4,
    onDutyCount: 1,
    isMedicalCare: true,
  });
  const crowdedMedical = load({
    id: "med",
    name: "Atención médica",
    code: "MED",
    waitingCount: 11,
    onDutyCount: 0,
    isMedicalCare: true,
  });

  it("suggests Atención médica when a selected specialty is crowded and medical care is not", () => {
    expect(
      buildTriageCrowdingWarning([nutrition, medical], ["nut"]),
    ).toMatchObject({
      kind: "suggest-medical",
      medicalCareName: "Atención médica",
    });
  });

  it("does not suggest Atención médica when medical care itself is crowded", () => {
    expect(
      buildTriageCrowdingWarning([nutrition, crowdedMedical], ["nut"]),
    ).toMatchObject({ kind: "high-load" });
    expect(
      buildTriageCrowdingWarning([nutrition, crowdedMedical], ["med"]),
    ).toMatchObject({ kind: "high-load" });
  });

  it("shows no warning for an uncrowded selection", () => {
    expect(
      buildTriageCrowdingWarning(
        [
          load({
            id: "psi",
            name: "Psicología",
            waitingCount: 3,
            onDutyCount: 1,
          }),
        ],
        ["psi"],
      ),
    ).toEqual({ kind: "none" });
  });
});

describe("medical care identification", () => {
  it("recognizes Atención médica by PRAS code or name", () => {
    expect(
      isMedicalCareDepartment({ name: "Atención médica", code: "MED" }),
    ).toBe(true);
    expect(
      isMedicalCareDepartment({ name: "Medical care", code: null }),
    ).toBe(true);
    expect(isMedicalCareDepartment({ name: "Nutrición", code: "NUT" })).toBe(
      false,
    );
  });
});

describe("triage crowding copy", () => {
  it("keeps English and Spanish triage crowding keys in parity", () => {
    const english = [...collectMessages(en).keys()].filter((key) =>
      key.startsWith("station.triage."),
    );
    const spanish = [...collectMessages(es).keys()].filter((key) =>
      key.startsWith("station.triage."),
    );
    expect(spanish.sort()).toEqual(english.sort());
    expect(es.station.triage.specialtyChip).toBe("{{name}} · {{count}} en espera");
    expect(en.station.triage.specialtyChip).toBe("{{name}} · {{count}} waiting");
    expect(es.station.hub.brigade).toBe("Brigada");
    expect(en.station.hub.brigade).toBe("Brigade");
    expect(es.station.triage.crowdingSuggestMedical).toContain("{{medicalCare}}");
    expect(en.station.triage.crowdingSuggestMedical).toContain("{{medicalCare}}");
    expect(es.station.triage.noAssignedStaff).toBe("Sin profesional asignado");
    expect(en.station.triage.noAssignedStaff).toBe("No assigned staff");
    expect(es.station.hub.brigade).toBe("Brigada");
    expect(en.station.hub.brigade).toBe("Brigade");
  });
});
