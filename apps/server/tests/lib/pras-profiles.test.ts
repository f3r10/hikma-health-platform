import { describe, expect, it } from "vitest";
import UserClinicPermissions from "@/models/user-clinic-permissions";
import {
  PRAS_DEPARTMENTS,
  PRAS_GAPS,
  PRAS_PERMISSION_KEYS,
  PRAS_PROFILES,
  mergePrasMetadata,
  permissionsForProfile,
  planPrasDepartments,
  prasLabel,
  type DepartmentSnapshot,
} from "@/lib/pras/catalog";

const idsFor = (codes: readonly string[]): DepartmentSnapshot[] =>
  codes.map((code, index) => ({
    id: `dept-${index}`,
    code,
    is_deleted: false,
  }));

describe("PRAS department catalog", () => {
  it("names the six Ecuador areas in Spanish, with English on the same object", () => {
    expect(PRAS_DEPARTMENTS.map((department) => department.code)).toEqual([
      "ENF",
      "MED",
      "NUT",
      "PSI",
      "ODO",
      "FAR",
    ]);
    expect(PRAS_DEPARTMENTS.map((department) => prasLabel(department.name))).toEqual([
      "Enfermería / triaje",
      "Atención médica",
      "Nutrición",
      "Psicología",
      "Odontología",
      "Farmacia",
    ]);
    expect(prasLabel(PRAS_DEPARTMENTS[0].name, "en")).toBe("Nursing / triage");
    // Unknown languages fall back to English, matching Language.getTranslation.
    expect(prasLabel(PRAS_DEPARTMENTS[0].name, "fr")).toBe("Nursing / triage");
  });

  it("lets only Farmacia dispense", () => {
    const dispensing = PRAS_DEPARTMENTS.filter(
      (department) => department.can_dispense_medications,
    ).map((department) => department.code);
    expect(dispensing).toEqual(["FAR"]);
    for (const department of PRAS_DEPARTMENTS) {
      expect(department.can_perform_labs).toBe(false);
      expect(department.can_perform_imaging).toBe(false);
    }
  });
});

describe("PRAS role profiles", () => {
  it("uses only the permission flags that already exist", () => {
    const modelKeys = Object.values(UserClinicPermissions.userPermissions).sort();
    expect([...PRAS_PERMISSION_KEYS].sort()).toEqual(modelKeys);
  });

  it("grants Enfermería registration and vitals, and refuses prescribing and dispensing", () => {
    expect(prasLabel(PRAS_PROFILES[0].label)).toBe("Enfermería");
    expect(permissionsForProfile("enfermeria")).toEqual({
      can_register_patients: true,
      can_view_history: true,
      can_edit_records: true,
      can_delete_records: false,
      is_clinic_admin: false,
      can_edit_other_provider_event: false,
      can_download_patient_reports: false,
      can_prescribe_medications: false,
      can_dispense_medications: false,
      can_delete_patient_visits: false,
      can_delete_patient_records: false,
    });
  });

  it("grants Médico chart access, record edits and prescribing", () => {
    expect(prasLabel(PRAS_PROFILES[1].label)).toBe("Médico");
    expect(permissionsForProfile("medico")).toEqual({
      can_register_patients: false,
      can_view_history: true,
      can_edit_records: true,
      can_delete_records: false,
      is_clinic_admin: false,
      can_edit_other_provider_event: false,
      can_download_patient_reports: false,
      can_prescribe_medications: true,
      can_dispense_medications: false,
      can_delete_patient_visits: false,
      can_delete_patient_records: false,
    });
  });

  it("grants Farmacia chart access and dispensing, and not inventory admin", () => {
    expect(prasLabel(PRAS_PROFILES[2].label)).toBe("Farmacia");
    expect(permissionsForProfile("farmacia")).toEqual({
      can_register_patients: false,
      can_view_history: true,
      can_edit_records: false,
      can_delete_records: false,
      is_clinic_admin: false,
      can_edit_other_provider_event: false,
      can_download_patient_reports: false,
      can_prescribe_medications: false,
      can_dispense_medications: true,
      can_delete_patient_visits: false,
      can_delete_patient_records: false,
    });
  });

  it("reports the gaps instead of inventing flags", () => {
    expect(PRAS_GAPS.map((gap) => gap.id)).toEqual([
      "vitals-share-edit-records",
      "chart-read-is-full-history",
      "consultations-share-edit-records",
      "prescribe-not-enforced-on-web",
      "inventory-requires-clinic-admin",
      "dispense-not-enforced-on-server-writes",
      "areas-are-not-permissions",
    ]);
    const inventory = PRAS_GAPS.find(
      (gap) => gap.id === "inventory-requires-clinic-admin",
    );
    expect(inventory?.summary).toMatch(/is_clinic_admin/);
    expect(inventory?.summary).toMatch(/can_manage_inventory/);
    expect(permissionsForProfile("farmacia").is_clinic_admin).toBe(false);
  });

  it("rejects an unknown profile", () => {
    expect(() => permissionsForProfile("odontologia")).toThrow(
      /Unknown PRAS profile/,
    );
  });
});

describe("planPrasDepartments", () => {
  it("creates the six areas when the clinic has none", () => {
    const plan = planPrasDepartments([]);
    expect(plan.map((step) => step.action)).toEqual([
      "create",
      "create",
      "create",
      "create",
      "create",
      "create",
    ]);
    expect(plan.map((step) => step.department.code)).toEqual([
      "ENF",
      "MED",
      "NUT",
      "PSI",
      "ODO",
      "FAR",
    ]);
  });

  it("is idempotent: a second plan against the rows it would write only updates", () => {
    const created = planPrasDepartments([]);
    const existing = idsFor(created.map((step) => step.department.code));
    const again = planPrasDepartments(existing);
    expect(again.map((step) => step.action)).toEqual([
      "update",
      "update",
      "update",
      "update",
      "update",
      "update",
    ]);
    expect(again.map((step) => step.id)).toEqual(existing.map((row) => row.id));

    const third = planPrasDepartments(
      again.map((step) => ({
        id: step.id ?? "",
        code: step.department.code,
        is_deleted: false,
      })),
    );
    expect(third).toEqual(again);
  });

  it("revives a soft-deleted area instead of inserting another row", () => {
    const existing = idsFor(["ENF"]).map((row) => ({
      ...row,
      is_deleted: true,
    }));
    const plan = planPrasDepartments(existing);
    const nursing = plan.find((step) => step.department.code === "ENF");
    expect(nursing).toMatchObject({ action: "revive", id: "dept-0" });
    expect(plan.filter((step) => step.action === "create")).toHaveLength(5);
  });

  it("keeps a live row when a deleted duplicate shares its code", () => {
    const plan = planPrasDepartments([
      { id: "deleted-first", code: "FAR", is_deleted: true },
      { id: "live", code: "far", is_deleted: false },
    ]);
    expect(plan.find((step) => step.department.code === "FAR")).toMatchObject({
      action: "update",
      id: "live",
    });
  });

  it("does not plan departments that are not part of PRAS", () => {
    const plan = planPrasDepartments([
      { id: "lab", code: "LAB", is_deleted: false },
      { id: "blank", code: "  ", is_deleted: false },
    ]);
    expect(plan).toHaveLength(6);
    expect(plan.every((step) => step.action === "create")).toBe(true);
  });

  it("updates the oldest row when two live rows share a code", () => {
    const plan = planPrasDepartments([
      { id: "older", code: "MED", is_deleted: false },
      { id: "newer", code: "MED", is_deleted: false },
    ]);
    expect(plan.find((step) => step.department.code === "MED")).toMatchObject({
      action: "update",
      id: "older",
    });
  });
});

describe("mergePrasMetadata", () => {
  it("keeps unrelated keys and stores both languages", () => {
    const merged = mergePrasMetadata(
      { local_note: "keep", pras: { code: "OLD" } },
      PRAS_DEPARTMENTS[5],
    );
    expect(merged.local_note).toBe("keep");
    expect(merged.pras).toEqual({
      code: "FAR",
      labels: { en: "Pharmacy", es: "Farmacia" },
      descriptions: PRAS_DEPARTMENTS[5].description,
    });
  });
});
