import { describe, expect, it } from "vitest";
import {
  buildStationCards,
  isNursingDepartment,
  isPharmacyDepartment,
  isSpecialtyDepartment,
  resolveActiveClinicId,
  specialtyDepartments,
  type StationDepartment,
} from "@/lib/station-flow";
import { collectMessages } from "@/i18n/messages";
import { en, es } from "@/i18n/resources";

const department = (
  overrides: Partial<StationDepartment> & Pick<StationDepartment, "id" | "name">,
): StationDepartment => ({
  clinic_id: "clinic-1",
  code: null,
  can_dispense_medications: false,
  status: "active",
  is_deleted: false,
  ...overrides,
});

describe("station card classification", () => {
  it("treats ENF and nursing names as the triage station", () => {
    expect(
      isNursingDepartment(department({ id: "1", name: "Enfermería / triaje", code: "ENF" })),
    ).toBe(true);
    expect(
      isNursingDepartment(department({ id: "2", name: "Nursing / triage" })),
    ).toBe(true);
    expect(
      isSpecialtyDepartment(department({ id: "3", name: "Atención médica", code: "MED" })),
    ).toBe(true);
  });

  it("treats FAR, pharmacy names, and dispensing departments as pharmacy", () => {
    expect(
      isPharmacyDepartment(department({ id: "1", name: "Farmacia", code: "FAR" })),
    ).toBe(true);
    expect(
      isPharmacyDepartment(
        department({
          id: "2",
          name: "Dispensario",
          can_dispense_medications: true,
        }),
      ),
    ).toBe(true);
    expect(
      isSpecialtyDepartment(department({ id: "3", name: "Farmacia", code: "FAR" })),
    ).toBe(false);
  });

  it("builds triage, dynamic specialties, and one pharmacy card without ENF/FAR duplicates", () => {
    const departments = [
      department({ id: "enf", name: "Enfermería / triaje", code: "ENF" }),
      department({ id: "med", name: "Atención médica", code: "MED" }),
      department({ id: "nut", name: "Nutrición", code: "NUT" }),
      department({ id: "far", name: "Farmacia", code: "FAR", can_dispense_medications: true }),
    ];

    const cards = buildStationCards(departments, {
      triage: 2,
      pharmacy: 1,
      byDepartmentId: { med: 4, nut: 0 },
    });

    expect(cards.map((card) => card.kind)).toEqual([
      "triage",
      "specialty",
      "specialty",
      "pharmacy",
    ]);
    expect(cards.map((card) => card.id)).toEqual([
      "triage",
      "med",
      "nut",
      "pharmacy",
    ]);
    expect(cards.find((card) => card.id === "med")?.waitingCount).toBe(4);
    expect(cards.filter((card) => card.kind === "pharmacy")).toHaveLength(1);
    expect(cards.filter((card) => card.kind === "triage")).toHaveLength(1);
    expect(cards.every((card) => card.assigned === false)).toBe(true);

    const assignedCards = buildStationCards(
      departments,
      {
        triage: 2,
        pharmacy: 1,
        byDepartmentId: { med: 4, nut: 0 },
      },
      ["med", "enf"],
    );
    expect(assignedCards.find((card) => card.id === "med")?.assigned).toBe(true);
    expect(assignedCards.find((card) => card.id === "triage")?.assigned).toBe(
      true,
    );
    expect(assignedCards.find((card) => card.id === "nut")?.assigned).toBe(false);
    expect(assignedCards).toHaveLength(cards.length);
  });

  it("adds and removes specialty cards when departments change", () => {
    const base = [
      department({ id: "med", name: "Atención médica", code: "MED" }),
      department({ id: "psi", name: "Psicología", code: "PSI" }),
    ];
    const withAdded = [
      ...base,
      department({ id: "odo", name: "Odontología", code: "ODO" }),
    ];
    const afterRemoval = base.filter((row) => row.id !== "psi");

    expect(specialtyDepartments(base).map((row) => row.id)).toEqual([
      "med",
      "psi",
    ]);
    expect(
      buildStationCards(withAdded, {
        triage: 0,
        pharmacy: 0,
        byDepartmentId: {},
      }).map((card) => card.id),
    ).toEqual(["triage", "med", "psi", "odo", "pharmacy"]);
    expect(
      buildStationCards(afterRemoval, {
        triage: 0,
        pharmacy: 0,
        byDepartmentId: {},
      }).map((card) => card.id),
    ).toEqual(["triage", "med", "pharmacy"]);
  });

  it("defaults the active brigade cleanly", () => {
    const clinics = [{ id: "a" }, { id: "b" }];
    expect(resolveActiveClinicId(clinics, "b", "a")).toBe("b");
    expect(resolveActiveClinicId(clinics, "missing", "b")).toBe("b");
    expect(resolveActiveClinicId(clinics, null, null)).toBe("a");
    expect(resolveActiveClinicId([], "a", "a")).toBeNull();
  });
});

describe("station i18n keys", () => {
  it("keeps station copy in both English and Spanish", () => {
    const english = [...collectMessages(en).keys()].filter((key) =>
      key.startsWith("station."),
    );
    const spanish = [...collectMessages(es).keys()].filter((key) =>
      key.startsWith("station."),
    );
    expect(english.length).toBeGreaterThan(20);
    expect(spanish.sort()).toEqual(english.sort());
    expect(en.nav.stationHub).toBe("Station Hub");
    expect(es.nav.stationHub).toBe("Estaciones");
    expect(en.station.hub.triageTitle).toBe("Nursing / Triage");
    expect(es.station.hub.triageTitle).toBe("Enfermería / Triaje");
    expect(en.station.consult.vitalsTitle).toBe("Today's vital signs");
    expect(es.station.consult.vitalsTitle).toBe("Signos vitales de hoy");
    expect(en.station.specialty.openConsult).toBe("Open consultation");
    expect(es.station.specialty.openConsult).toBe("Abrir consulta");
  });
});
