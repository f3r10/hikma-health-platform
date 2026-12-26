import { describe, expect, it } from "vitest";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import {
  canAccessWebPath,
  isAdminOnlyWebPath,
  isClinicalWebPath,
  isClinicalWebRole,
  PROVIDER_LANDING_PATH,
  webLandingPath,
} from "@/lib/auth/web-access";
import { en, es } from "@/i18n/resources";
import { collectMessages } from "@/i18n/messages";

const SERVER_SRC = join(__dirname, "../../src");

const CLINICAL_SERVER_FNS = [
  "lib/server-functions/station.ts::getStationBootstrap",
  "lib/server-functions/station.ts::getStationTriageContext",
  "lib/server-functions/station.ts::getStationTriageSpecialtyLoads",
  "lib/server-functions/station.ts::registerStationPatient",
  "lib/server-functions/station.ts::saveStationVitals",
  "lib/server-functions/station.ts::sendStationPatientToSpecialties",
  "lib/server-functions/station.ts::getStationSpecialtyQueue",
  "lib/server-functions/station.ts::completeStationSpecialty",
  "lib/server-functions/station.ts::setStationSpecialtyOnDuty",
  "lib/server-functions/station.ts::claimStationSpecialtyAppointment",
  "lib/server-functions/station.ts::reassignStationSpecialtyAppointment",
  "lib/server-functions/station.ts::getStationPharmacyQueue",
  "lib/server-functions/station-consultation.ts::getStationConsultation",
  "lib/server-functions/station-consultation.ts::saveStationConsultationEvent",
  "lib/server-functions/station-consultation.ts::updateStationConsultationEvent",
  "lib/server-functions/station-consultation.ts::saveStationConsultationPrescription",
  "lib/server-functions/patients.tsx::getAllPatients",
  "lib/server-functions/patients.tsx::searchPatients",
  "lib/server-functions/patients.tsx::getPatientById",
  "lib/server-functions/patients.tsx::createPatient",
  "lib/server-functions/patients.tsx::updatePatient",
  "routes/app/patients.register.tsx::createPatient",
  "routes/app/patients.register.tsx::getAllPatientRegistrationForms",
  "lib/server-functions/patient-registration-forms.ts::getPatientRegistrationForm",
  "lib/server-functions/vitals.tsx::getPatientVitals",
  "lib/server-functions/vitals.tsx::getMostRecentVital",
  "lib/server-functions/vitals.tsx::getVitalsByDateRange",
  "lib/server-functions/vitals.tsx::createPatientVital",
  "lib/server-functions/events.ts::getVisitEvents",
  "lib/server-functions/visits.ts::getPatientVisits",
  "lib/server-functions/patient-problems.ts::getPatientProblems",
  "lib/server-functions/prescriptions.ts::getPrescriptionsPage",
  "lib/server-functions/prescriptions.ts::togglePrescriptionStatus",
  "lib/server-functions/prescriptions.ts::getPatientPrescriptions",
  "routes/app/prescriptions.edit.$.tsx::savePrescription",
  "routes/app/prescriptions.edit.$.tsx::getPrescriptionById",
  "lib/server-functions/appointments.ts::getAppointmentsByPatientId",
];

const ADMIN_SERVER_FNS = [
  "routes/app/index.tsx::getSummaryStats",
  "lib/server-functions/users.ts::getClinicIdsWithUserPermission",
  "lib/server-functions/users.ts::getUserClinicPermissions",
  "lib/server-functions/users.ts::getClinicAreasForAssignment",
  "lib/server-functions/users.ts::getUserAssignedAreas",
  "lib/server-functions/users.ts::getUsersAreaAssignmentMap",
  "lib/server-functions/users.ts::saveUserAreaAssignments",
  "lib/server-functions/clinics.ts::getClinicById",
  "lib/server-functions/clinics.ts::createDepartment",
  "lib/server-functions/clinics.ts::seedPrasDepartmentsForClinic",
  "lib/server-functions/clinics.ts::deleteDepartment",
  "lib/server-functions/event-forms.ts::getEventForms",
  "lib/server-functions/events.ts::getEventsByFormId",
  "lib/server-functions/inventory.ts::removeDrugFromClinic",
  "lib/server-functions/inventory.ts::clearClinicInventory",
  "lib/server-functions/drugs.ts::saveDrug",
  "lib/server-functions/drugs.ts::getDrugStats",
  "lib/server-functions/setup.ts::getDefaultCredentialStatusFn",
  "lib/server-functions/export-access.ts::createAttachmentExportGrant",
  "lib/server-functions/reports.ts::getReport",
  "lib/server-functions/sync-audit.ts::getSyncEvents",
  "routes/app/users.index.tsx::deleteUser",
  "routes/app/clinics.index.tsx::deleteClinic",
  "routes/app/settings.devices.index.tsx::getAllDevices",
  "routes/app/patients.customize-registration-form.tsx::saveForm",
  "routes/app/event-forms.index.tsx::deleteForm",
];

const ADMIN_ROUTE_FILES = [
  "routes/app/index.tsx",
  "routes/app/users.index.tsx",
  "routes/app/users.edit.$.tsx",
  "routes/app/users.manage-permissions.$.tsx",
  "routes/app/clinics.index.tsx",
  "routes/app/clinics.edit.$.tsx",
  "routes/app/clinics.$id.index.tsx",
  "routes/app/settings.configurations.index.tsx",
  "routes/app/settings.configurations.patient-view-actions.tsx",
  "routes/app/settings.devices.index.tsx",
  "routes/app/settings.devices.edit.$.tsx",
  "routes/app/settings.register-mobile-app.tsx",
  "routes/app/event-forms.index.tsx",
  "routes/app/event-forms.edit.$.tsx",
  "routes/app/patients.customize-registration-form.tsx",
  "routes/app/inventory/drug-catalogue.index.tsx",
  "routes/app/inventory/drug-catalogue.edit.$.tsx",
  "routes/app/inventory/clinic-inventory.index.tsx",
  "routes/app/inventory/clinic-inventory.drug.edit.$.tsx",
  "routes/app/appointments.index.tsx",
  "routes/app/appointments.edit.$.tsx",
  "routes/app/education/index.tsx",
  "routes/app/education/$id.editor.tsx",
  "routes/app/reports/index.tsx",
  "routes/app/reports/$id.index.tsx",
  "routes/app/reports/$id.edit.tsx",
  "routes/app/data.events.tsx",
  "routes/app/audit.sync-attempts.tsx",
  "routes/app/entries.tsx",
];

const CLINICAL_ROUTE_FILES = [
  "routes/app/station.index.tsx",
  "routes/app/station.triage.tsx",
  "routes/app/station.pharmacy.tsx",
  "routes/app/station.specialty.$departmentId.tsx",
  "routes/app/station.specialty.$departmentId_.consult.$appointmentId.tsx",
  "routes/app/patients.index.tsx",
  "routes/app/patients.register.tsx",
  "routes/app/patients.$id.tsx",
  "routes/app/prescriptions.index.tsx",
  "routes/app/prescriptions.edit.$.tsx",
];

function walk(dir: string, out: string[] = []): string[] {
  for (const entry of readdirSync(dir)) {
    if (entry === "node_modules" || entry.startsWith(".")) continue;
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full, out);
    else if (/\.tsx?$/.test(full) && !full.endsWith(".d.ts")) out.push(full);
  }
  return out;
}

function extractServerFns(file: string) {
  const src = readFileSync(file, "utf8");
  const rel = relative(SERVER_SRC, file).replace(/\\/g, "/");
  const declRe = /(?:export\s+)?const\s+(\w+)\s*=\s*createServerFn\b/g;
  const matches = [...src.matchAll(declRe)];
  return matches.map((m, i) => {
    const start = m.index!;
    const end = i + 1 < matches.length ? matches[i + 1].index! : src.length;
    return {
      key: `${rel}::${m[1]}`,
      body: src.slice(start, end),
    };
  });
}

const serverFns = new Map(
  walk(SERVER_SRC)
    .flatMap(extractServerFns)
    .map((fn) => [fn.key, fn.body]),
);

describe("provider web access rules", () => {
  it("lets providers, admins, and super_admins into the web app", () => {
    expect(isClinicalWebRole("provider")).toBe(true);
    expect(isClinicalWebRole("admin")).toBe(true);
    expect(isClinicalWebRole("super_admin")).toBe(true);
    expect(isClinicalWebRole("registrar")).toBe(false);
  });

  it("lands providers on Estaciones and keeps admin landing on /app", () => {
    expect(webLandingPath("provider")).toBe("/app/station");
    expect(PROVIDER_LANDING_PATH).toBe("/app/station");
    expect(webLandingPath("admin")).toBe("/app");
    expect(webLandingPath("super_admin")).toBe("/app");
  });

  it("allows providers onto clinical station, patient, and prescription paths", () => {
    const allowed = [
      "/app/station",
      "/app/station/",
      "/app/station/triage",
      "/app/station/pharmacy",
      "/app/station/specialty/dept-1",
      "/app/station/specialty/dept-1/consult/appt-1",
      "/app/patients",
      "/app/patients/register",
      "/app/patients/patient-1",
      "/app/prescriptions",
      "/app/prescriptions/edit/new",
    ];
    for (const path of allowed) {
      expect(isClinicalWebPath(path), path).toBe(true);
      expect(canAccessWebPath("provider", path), path).toBe(true);
    }
  });

  it("blocks providers from admin-only web paths", () => {
    const blocked = [
      "/app",
      "/app/",
      "/app/users",
      "/app/clinics",
      "/app/settings/devices",
      "/app/settings/configurations",
      "/app/event-forms",
      "/app/patients/customize-registration-form",
      "/app/inventory/drug-catalogue",
      "/app/appointments",
      "/app/education",
      "/app/reports",
      "/app/data/events",
      "/app/audit/sync-attempts",
    ];
    for (const path of blocked) {
      expect(isAdminOnlyWebPath(path), path).toBe(true);
      expect(canAccessWebPath("provider", path), path).toBe(false);
      expect(canAccessWebPath("admin", path), path).toBe(true);
      expect(canAccessWebPath("super_admin", path), path).toBe(true);
    }
  });
});

describe("clinical and admin server-function gates", () => {
  it("gates clinical workflows with clinicalMiddleware", () => {
    const missing = CLINICAL_SERVER_FNS.filter((key) => {
      const body = serverFns.get(key);
      return !body || !body.includes("clinicalMiddleware");
    });
    expect(missing).toEqual([]);
  });

  it("keeps admin-only server functions behind admin or super_admin gates", () => {
    const missing = ADMIN_SERVER_FNS.filter((key) => {
      const body = serverFns.get(key) ?? "";
      const gated =
        body.includes("adminMiddleware") ||
        body.includes("superAdminMiddleware") ||
        body.includes("SUPER_ADMIN") ||
        body.includes("Unauthorized");
      return !gated || body.includes("clinicalMiddleware");
    });
    expect(missing).toEqual([]);
  });
});

describe("route beforeLoad gates", () => {
  it("requires admin beforeLoad on admin-only routes", () => {
    const missing = ADMIN_ROUTE_FILES.filter((rel) => {
      const src = readFileSync(join(SERVER_SRC, rel), "utf8");
      return !src.includes("requireAdminRoute");
    });
    expect(missing).toEqual([]);
  });

  it("requires clinical beforeLoad on provider-accessible routes", () => {
    const missing = CLINICAL_ROUTE_FILES.filter((rel) => {
      const src = readFileSync(join(SERVER_SRC, rel), "utf8");
      return !src.includes("requireClinicalRoute");
    });
    expect(missing).toEqual([]);
  });

  it("redirects providers from /app to Estaciones in the app layout", () => {
    const src = readFileSync(join(SERVER_SRC, "routes/app.tsx"), "utf8");
    expect(src).toContain("canAccessWebPath");
    expect(src).toContain("PROVIDER_LANDING_PATH");
  });

  it("keeps the consultation workspace un-nested from the specialty queue route", () => {
    const consultFile =
      "routes/app/station.specialty.$departmentId_.consult.$appointmentId.tsx";
    expect(
      readFileSync(join(SERVER_SRC, consultFile), "utf8"),
    ).toContain("requireClinicalRoute");

    const tree = readFileSync(join(SERVER_SRC, "routeTree.gen.ts"), "utf8");
    expect(tree).toContain(
      "station.specialty.$departmentId_.consult.$appointmentId",
    );
    expect(tree).toMatch(
      /AppStationSpecialtyDepartmentIdConsultAppointmentIdRoute\s*=\s*[\s\S]*?getParentRoute: \(\) => AppRoute/,
    );
    expect(tree).not.toMatch(
      /AppStationSpecialtyDepartmentIdConsultAppointmentIdRoute\s*=\s*[\s\S]*?getParentRoute: \(\) => AppStationSpecialtyDepartmentIdRoute/,
    );
  });
});

describe("provider web i18n", () => {
  it("keeps English and Spanish keys in parity, including unauthorized copy", () => {
    const english = collectMessages(en);
    const spanish = collectMessages(es);
    expect([...spanish.keys()].sort()).toEqual([...english.keys()].sort());
    expect(english.get("auth.unauthorizedTitle")).toBeTruthy();
    expect(spanish.get("auth.unauthorizedTitle")).toBeTruthy();
    expect(spanish.get("nav.stationHub")).toBe("Estaciones");
    expect(english.get("patients.registration.unavailableProviderBody")).toBeTruthy();
    expect(spanish.get("patients.registration.unavailableProviderBody")).toBeTruthy();
  });
});
