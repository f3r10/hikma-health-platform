import { describe, expect, it } from "vitest";
import {
  mergeOnDutyMetadata,
  parseOnDutyMap,
  pickLeastLoadedDoctor,
  STATION_ON_DUTY_METADATA_KEY,
} from "@/lib/station-duty";
import { CLINICAL_WEB_ROLES } from "@/lib/auth/web-access";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";

describe("station duty helpers", () => {
  it("reads on-duty doctors from department metadata and ignores unrelated keys", () => {
    const parsed = parseOnDutyMap({
      pras: { code: "MED" },
      [STATION_ON_DUTY_METADATA_KEY]: {
        "doc-a": { since: "2026-12-25T08:00:00.000Z" },
        "doc-b": "2026-12-25T08:05:00.000Z",
        broken: { since: 12 },
      },
    });

    expect(parsed).toEqual({
      "doc-a": { since: "2026-12-25T08:00:00.000Z" },
      "doc-b": { since: "2026-12-25T08:05:00.000Z" },
    });
  });

  it("merges on-duty state without dropping PRAS metadata", () => {
    const merged = mergeOnDutyMetadata(
      { pras: { code: "MED" }, note: "keep" },
      { "doc-a": { since: "2026-12-25T08:00:00.000Z" } },
    );
    expect(merged.pras).toEqual({ code: "MED" });
    expect(merged.note).toBe("keep");
    expect(merged[STATION_ON_DUTY_METADATA_KEY]).toEqual({
      "doc-a": { since: "2026-12-25T08:00:00.000Z" },
    });

    const cleared = mergeOnDutyMetadata(merged, {});
    expect(cleared.pras).toEqual({ code: "MED" });
    expect(cleared[STATION_ON_DUTY_METADATA_KEY]).toBeUndefined();
  });

  it("picks the least-loaded on-duty doctor with a deterministic tie-breaker", () => {
    expect(pickLeastLoadedDoctor([])).toBeNull();
    expect(
      pickLeastLoadedDoctor([
        {
          userId: "doc-a",
          since: "2026-12-25T08:00:00.000Z",
          waitingCount: 2,
        },
        {
          userId: "doc-b",
          since: "2026-12-25T08:05:00.000Z",
          waitingCount: 0,
        },
      ]),
    ).toBe("doc-b");
    expect(
      pickLeastLoadedDoctor([
        {
          userId: "doc-b",
          since: "2026-12-25T08:05:00.000Z",
          waitingCount: 1,
        },
        {
          userId: "doc-a",
          since: "2026-12-25T08:00:00.000Z",
          waitingCount: 1,
        },
      ]),
    ).toBe("doc-a");
    expect(
      pickLeastLoadedDoctor([
        {
          userId: "doc-b",
          since: "2026-12-25T08:00:00.000Z",
          waitingCount: 1,
        },
        {
          userId: "doc-a",
          since: "2026-12-25T08:00:00.000Z",
          waitingCount: 1,
        },
      ]),
    ).toBe("doc-a");
  });
});

describe("station duty access and copy", () => {
  it("keeps provider among the clinical web roles used by clinicalMiddleware", () => {
    expect(CLINICAL_WEB_ROLES).toContain("provider");
    expect(CLINICAL_WEB_ROLES).toContain("admin");
    expect(CLINICAL_WEB_ROLES).toContain("super_admin");
  });

  it("keeps English and Spanish specialty duty keys in parity", () => {
    const english = [...collectMessages(en).keys()].filter((key) =>
      key.startsWith("station.specialty."),
    );
    const spanish = [...collectMessages(es).keys()].filter((key) =>
      key.startsWith("station.specialty."),
    );
    expect(spanish.sort()).toEqual(english.sort());
    expect(en.station.specialty.onDutyToggle).toBe("On duty");
    expect(es.station.specialty.onDutyToggle).toBe("En turno");
    expect(en.station.specialty.myQueue).toBe("My queue");
    expect(es.station.specialty.myQueue).toBe("Mi cola");
    expect(en.station.specialty.allSpecialty).toBe("All specialty");
    expect(es.station.specialty.allSpecialty).toBe("Toda la especialidad");
    expect(en.station.specialty.unassigned).toBe("Unassigned");
    expect(es.station.specialty.unassigned).toBe("Sin asignar");
    expect(es.station.hub.brigade).toBe("Brigada");
  });
});
