import { describe, expect, it } from "vitest";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";
import {
  inspectStationTriageVitals,
  specialtyRoutingBlocked,
  stationVitalsHaveAnyValue,
  TRIAGE_VITALS_INVALID_ERROR,
  TRIAGE_VITALS_REQUIRED_ERROR,
  triageVitalsValidationError,
} from "@/lib/station-triage-rules";

const completeVitals = {
  systolic_bp: 118,
  diastolic_bp: 76,
  heart_rate: 72,
  temperature_celsius: 36.6,
  oxygen_saturation: 98,
  respiratory_rate: 16,
  weight_kg: 70,
  height_cm: 165,
};

describe("triage vitals requirement", () => {
  it("treats a fully blank vitals form as missing every required field", () => {
    expect(stationVitalsHaveAnyValue(null)).toBe(false);
    expect(stationVitalsHaveAnyValue({})).toBe(false);
    expect(stationVitalsHaveAnyValue({ pain_level: 0 })).toBe(false);
    const inspection = inspectStationTriageVitals({});
    expect(inspection.complete).toBe(false);
    expect(inspection.issues.map((issue) => issue.field)).toEqual([
      "systolic_bp",
      "diastolic_bp",
      "heart_rate",
      "temperature_celsius",
      "oxygen_saturation",
      "respiratory_rate",
      "weight_kg",
      "height_cm",
    ]);
    expect(triageVitalsValidationError(inspection.issues)).toContain(
      TRIAGE_VITALS_REQUIRED_ERROR,
    );
    expect(triageVitalsValidationError(inspection.issues)).toContain("height_cm");
  });

  it("rejects partial vitals even when one field is present", () => {
    expect(stationVitalsHaveAnyValue({ heart_rate: 72 })).toBe(true);
    const inspection = inspectStationTriageVitals({
      systolic_bp: 118,
      diastolic_bp: 76,
    });
    expect(inspection.complete).toBe(false);
    expect(inspection.issues.map((issue) => issue.field)).toEqual(
      expect.arrayContaining([
        "heart_rate",
        "temperature_celsius",
        "oxygen_saturation",
        "respiratory_rate",
        "weight_kg",
        "height_cm",
      ]),
    );
  });

  it("accepts a complete valid vital-sign set and keeps pain optional", () => {
    expect(inspectStationTriageVitals(completeVitals).complete).toBe(true);
    expect(
      inspectStationTriageVitals({ ...completeVitals, pain_level: 0 }).complete,
    ).toBe(true);
  });

  it("rejects out-of-range vital signs", () => {
    const inspection = inspectStationTriageVitals({
      ...completeVitals,
      oxygen_saturation: 140,
    });
    expect(inspection.complete).toBe(false);
    expect(inspection.issues).toEqual([
      { field: "oxygen_saturation", kind: "invalid" },
    ]);
    expect(triageVitalsValidationError(inspection.issues)).toContain(
      TRIAGE_VITALS_INVALID_ERROR,
    );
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
    expect(es.station.triage.vitalsRequired).toContain("signos vitales");
    expect(en.station.triage.vitalsRequired).toContain("vital sign");
    expect(es.station.triage.vitalMissing).toBe("Este signo vital es obligatorio.");
    expect(en.station.triage.vitalMissing).toBe("This vital sign is required.");
    expect(es.station.hub.brigade).toBe("Brigada");
    expect(en.station.hub.brigade).toBe("Brigade");
  });
});
