import type { DeepString } from "./messages";
import { catalog as enCommon } from "./locales/en/common";
import { catalog as enNav } from "./locales/en/nav";
import { catalog as enAuth } from "./locales/en/auth";
import { catalog as enSetup } from "./locales/en/setup";
import { catalog as enDashboard } from "./locales/en/dashboard";
import { catalog as enShell } from "./locales/en/shell";
import { catalog as enPatientsUi } from "./locales/en/patientsUi";
import { catalog as enPatients } from "./locales/en/patients";
import { catalog as enAppointments } from "./locales/en/appointments";
import { catalog as enStation } from "./locales/en/station";
import { catalog as enClinics } from "./locales/en/clinics";
import { catalog as enUsers } from "./locales/en/users";
import { catalog as enSettings } from "./locales/en/settings";
import { catalog as enAudit } from "./locales/en/audit";
import { catalog as enPrescriptions } from "./locales/en/prescriptions";
import { catalog as enInventory } from "./locales/en/inventory";
import { catalog as enEventForms } from "./locales/en/eventForms";
import { catalog as enFormBuilder } from "./locales/en/formBuilder";
import { catalog as enEducation } from "./locales/en/education";
import { catalog as enReports } from "./locales/en/reports";
import { catalog as enData } from "./locales/en/data";
import { catalog as esCommon } from "./locales/es/common";
import { catalog as esNav } from "./locales/es/nav";
import { catalog as esAuth } from "./locales/es/auth";
import { catalog as esSetup } from "./locales/es/setup";
import { catalog as esDashboard } from "./locales/es/dashboard";
import { catalog as esShell } from "./locales/es/shell";
import { catalog as esPatientsUi } from "./locales/es/patientsUi";
import { catalog as esPatients } from "./locales/es/patients";
import { catalog as esAppointments } from "./locales/es/appointments";
import { catalog as esStation } from "./locales/es/station";
import { catalog as esClinics } from "./locales/es/clinics";
import { catalog as esUsers } from "./locales/es/users";
import { catalog as esSettings } from "./locales/es/settings";
import { catalog as esAudit } from "./locales/es/audit";
import { catalog as esPrescriptions } from "./locales/es/prescriptions";
import { catalog as esInventory } from "./locales/es/inventory";
import { catalog as esEventForms } from "./locales/es/eventForms";
import { catalog as esFormBuilder } from "./locales/es/formBuilder";
import { catalog as esEducation } from "./locales/es/education";
import { catalog as esReports } from "./locales/es/reports";
import { catalog as esData } from "./locales/es/data";

export const en = {
  common: enCommon,
  nav: enNav,
  auth: enAuth,
  setup: enSetup,
  dashboard: enDashboard,
  shell: enShell,
  patientsUi: enPatientsUi,
  patients: enPatients,
  appointments: enAppointments,
  station: enStation,
  clinics: enClinics,
  users: enUsers,
  settings: enSettings,
  audit: enAudit,
  prescriptions: enPrescriptions,
  inventory: enInventory,
  eventForms: enEventForms,
  formBuilder: enFormBuilder,
  education: enEducation,
  reports: enReports,
  data: enData,
};

export const es = {
  common: esCommon satisfies DeepString<typeof enCommon>,
  nav: esNav satisfies DeepString<typeof enNav>,
  auth: esAuth satisfies DeepString<typeof enAuth>,
  setup: esSetup satisfies DeepString<typeof enSetup>,
  dashboard: esDashboard satisfies DeepString<typeof enDashboard>,
  shell: esShell satisfies DeepString<typeof enShell>,
  patientsUi: esPatientsUi satisfies DeepString<typeof enPatientsUi>,
  patients: esPatients satisfies DeepString<typeof enPatients>,
  appointments: esAppointments satisfies DeepString<typeof enAppointments>,
  station: esStation satisfies DeepString<typeof enStation>,
  clinics: esClinics satisfies DeepString<typeof enClinics>,
  users: esUsers satisfies DeepString<typeof enUsers>,
  settings: esSettings satisfies DeepString<typeof enSettings>,
  audit: esAudit satisfies DeepString<typeof enAudit>,
  prescriptions: esPrescriptions satisfies DeepString<typeof enPrescriptions>,
  inventory: esInventory satisfies DeepString<typeof enInventory>,
  eventForms: esEventForms satisfies DeepString<typeof enEventForms>,
  formBuilder: esFormBuilder satisfies DeepString<typeof enFormBuilder>,
  education: esEducation satisfies DeepString<typeof enEducation>,
  reports: esReports satisfies DeepString<typeof enReports>,
  data: esData satisfies DeepString<typeof enData>,
};

export const resources = {
  en: { translation: en },
  es: { translation: es },
} as const;
