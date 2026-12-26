import { describe, expect, it } from "vitest";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";
import {
  specialtyRoutingBlocked,
  stationVitalsHaveAnyValue,
} from "@/lib/station-triage-rules";

describe("triage vitals requirement", () => {
  it("treats a fully blank vitals form as missing", () => {
    expect(stationVitalsHaveAnyValue(null)).toBe(false);
    expect(stationVitalsHaveAnyValue({})).toBe(false);
    expect(
      stationVitalsHaveAnyValue({
        systolic_bp: null,
        heart_rate: null,
        weight_kg: null,
      }),
    ).toBe(false);
  });

  it("accepts any single recorded vital sign", () => {
    expect(stationVitalsHaveAnyValue({ heart_rate: 72 })).toBe(true);
    expect(stationVitalsHaveAnyValue({ temperature_celsius: 36.6 })).toBe(true);
    expect(stationVitalsHaveAnyValue({ pain_level: 0 })).toBe(true);
  });
});

describe("unstaffed specialty routing", () => {
  it("keeps every specialty routable on a legacy brigade with no assignments", () => {
    expect(
      specialtyRoutingBlocked({
        brigadeHasAssignments: false,
        assignedStaffCount: 0,
      }),
    ).toBe(false);
  });

  it("blocks a specialty with zero assigned staff once the brigade has assignments", () => {
    expect(
      specialtyRoutingBlocked({
        brigadeHasAssignments: true,
        assignedStaffCount: 0,
      }),
    ).toBe(true);
  });

  it("keeps a staffed specialty routable even when nobody is on duty yet", () => {
    expect(
      specialtyRoutingBlocked({
        brigadeHasAssignments: true,
        assignedStaffCount: 1,
      }),
    ).toBe(false);
  });
});

describe("triage routing copy", () => {
  it("keeps English and Spanish triage routing keys in parity", () => {
    const english = [...collectMessages(en).keys()].filter((key) =>
      key.startsWith("station.triage."),
    );
    const spanish = [...collectMessages(es).keys()].filter((key) =>
      key.startsWith("station.triage."),
    );
    expect(spanish.sort()).toEqual(english.sort());
    expect(es.station.triage.noAssignedStaff).toBe("Sin profesional asignado");
    expect(en.station.triage.noAssignedStaff).toBe("No assigned staff");
    expect(es.station.triage.vitalsRequired).toContain("signo vital");
    expect(en.station.triage.vitalsRequired).toContain("vital sign");
    expect(es.station.hub.brigade).toBe("Brigada");
    expect(en.station.hub.brigade).toBe("Brigade");
  });
});
