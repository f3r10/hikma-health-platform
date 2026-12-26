import { describe, expect, it } from "vitest";
import {
  ASSIGNED_USER_IDS_METADATA_KEY,
  canToggleSpecialtyDuty,
  departmentHasAssignedUsers,
  filterOnDutyUserIds,
  mergeAssignedUserIds,
  parseAssignedUserIds,
  userIsAssignedToDepartment,
} from "@/lib/user-area-assignment";
import { mergeOnDutyMetadata, STATION_ON_DUTY_METADATA_KEY } from "@/lib/station-duty";
import { mergePrasMetadata } from "@/lib/pras/catalog";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";

describe("user area assignment metadata", () => {
  it("reads assigned user ids and ignores unrelated metadata", () => {
    expect(
      parseAssignedUserIds({
        pras: { code: "MED" },
        [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-a", "doc-a", " ", "doc-b"],
      }),
    ).toEqual(["doc-a", "doc-b"]);
    expect(parseAssignedUserIds({ pras: { code: "MED" } })).toEqual([]);
    expect(departmentHasAssignedUsers({})).toBe(false);
    expect(
      userIsAssignedToDepartment(
        { [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-a"] },
        "doc-a",
      ),
    ).toBe(true);
  });

  it("merges assignments without dropping duty or PRAS metadata", () => {
    const merged = mergeAssignedUserIds(
      {
        pras: { code: "MED" },
        [STATION_ON_DUTY_METADATA_KEY]: {
          "doc-a": { since: "2026-12-25T08:00:00.000Z" },
        },
      },
      ["doc-b", "doc-a"],
    );
    expect(merged.pras).toEqual({ code: "MED" });
    expect(merged[STATION_ON_DUTY_METADATA_KEY]).toEqual({
      "doc-a": { since: "2026-12-25T08:00:00.000Z" },
    });
    expect(merged[ASSIGNED_USER_IDS_METADATA_KEY]).toEqual(["doc-a", "doc-b"]);

    const cleared = mergeAssignedUserIds(merged, []);
    expect(cleared[ASSIGNED_USER_IDS_METADATA_KEY]).toBeUndefined();
    expect(cleared.pras).toEqual({ code: "MED" });
  });

  it("keeps assigned users when duty or PRAS metadata is rewritten", () => {
    const withDuty = mergeOnDutyMetadata(
      { [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-a"] },
      { "doc-a": { since: "2026-12-25T08:00:00.000Z" } },
    );
    expect(withDuty[ASSIGNED_USER_IDS_METADATA_KEY]).toEqual(["doc-a"]);

    const withPras = mergePrasMetadata(
      { [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-a"] },
      {
        code: "MED",
        name: { en: "Medical care", es: "Atención médica" },
        description: { en: "Consultations", es: "Consultas" },
        can_dispense_medications: false,
        can_perform_labs: false,
        can_perform_imaging: false,
      },
    );
    expect(withPras[ASSIGNED_USER_IDS_METADATA_KEY]).toEqual(["doc-a"]);
  });

  it("falls back to any clinical user only while the brigade has no area assignments", () => {
    expect(
      canToggleSpecialtyDuty({
        metadata: {},
        userId: "doc-b",
        turningOn: true,
        currentlyOnDuty: false,
        brigadeHasAssignments: false,
      }),
    ).toBe(true);
    expect(
      canToggleSpecialtyDuty({
        metadata: { [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-a"] },
        userId: "doc-b",
        turningOn: true,
        currentlyOnDuty: false,
        brigadeHasAssignments: true,
      }),
    ).toBe(false);
    expect(
      canToggleSpecialtyDuty({
        metadata: { [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-a"] },
        userId: "doc-a",
        turningOn: true,
        currentlyOnDuty: false,
        brigadeHasAssignments: true,
      }),
    ).toBe(true);
    expect(
      canToggleSpecialtyDuty({
        metadata: {},
        userId: "nurse-a",
        turningOn: true,
        currentlyOnDuty: false,
        brigadeHasAssignments: true,
      }),
    ).toBe(false);
    expect(
      filterOnDutyUserIds(
        ["doc-a", "doc-b"],
        { [ASSIGNED_USER_IDS_METADATA_KEY]: ["doc-a"] },
        true,
      ),
    ).toEqual(["doc-a"]);
    expect(filterOnDutyUserIds(["doc-a", "doc-b"], {}, false)).toEqual([
      "doc-a",
      "doc-b",
    ]);
    expect(filterOnDutyUserIds(["doc-a", "nurse-a"], {}, true)).toEqual([]);
  });
});

describe("user area assignment copy", () => {
  it("keeps English and Spanish assignment keys in parity", () => {
    const english = [...collectMessages(en).keys()];
    const spanish = [...collectMessages(es).keys()];
    expect(spanish.sort()).toEqual(english.sort());
    expect(en.users.columns.areas).toBe("Areas");
    expect(es.users.columns.areas).toBe("Áreas");
    expect(en.users.form.areas).toBe("Brigade areas");
    expect(es.users.form.areas).toBe("Áreas de la brigada");
    expect(en.station.hub.yourStation).toBe("Your station");
    expect(es.station.hub.yourStation).toBe("Tu estación");
    expect(en.station.specialty.noStaffAssigned).toBe(
      "No staff assigned to this specialty",
    );
    expect(es.station.specialty.noStaffAssigned).toBe(
      "No hay personal asignado a esta especialidad",
    );
    expect(es.users.form.clinic).toBe("Brigada");
    expect(en.users.form.clinic).toBe("Brigade");
  });
});
