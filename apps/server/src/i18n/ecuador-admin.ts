import {
  DOCUMENT_TYPE_COLUMN,
  identityDocumentError,
  normalizeDocumentType,
  placeErrorCode,
} from "@hikmahealth/ecuador";
import type { TFunction } from "i18next";
import type { RegistrationFieldView } from "@/components/form-builder/PatientRegistrationFields";

const CEDULA_ERROR_KEYS = {
  length: "patients.ecuador.errors.length",
  province: "patients.ecuador.errors.province",
  third_digit: "patients.ecuador.errors.third_digit",
  check_digit: "patients.ecuador.errors.check_digit",
} as const;

const PLACE_ERROR_KEYS = {
  invalid: "patients.ecuador.errors.placeInvalid",
  province: "patients.ecuador.errors.placeProvince",
  canton: "patients.ecuador.errors.placeCanton",
  parish: "patients.ecuador.errors.placeParish",
} as const;

/** Admin validation copy for a cédula or passport, in the active UI language. */
export function ecuadorIdentityMessage(
  t: TFunction,
  documentType: unknown,
  number: unknown,
): string | null {
  const code = identityDocumentError(documentType, number);
  if (!code) return null;
  return t(CEDULA_ERROR_KEYS[code]);
}

/** Admin validation copy for a DPA place, in the active UI language. */
export function ecuadorPlaceMessage(
  t: TFunction,
  value: unknown,
): string | null {
  const code = placeErrorCode(value);
  if (!code) return null;
  return t(PLACE_ERROR_KEYS[code]);
}

export function ecuadorDocumentTypeLabel(
  t: TFunction,
  documentType: string,
): string {
  const normalized = normalizeDocumentType(documentType);
  if (normalized === "cedula") return t("patients.ecuador.cedula");
  if (normalized === "pasaporte") return t("patients.ecuador.passport");
  return documentType;
}

/**
 * Registration labels and document-type options follow the admin UI when
 * the form language is English or Spanish. Arabic keeps the form's own
 * translations.
 */
export function withEcuadorAdminCopy(
  view: RegistrationFieldView,
  t: TFunction,
  language: string,
  ecuadorForm: boolean,
): RegistrationFieldView {
  if (!ecuadorForm || (language !== "en" && language !== "es")) return view;

  if (view.column === "government_id") {
    return { ...view, label: t("patients.ecuador.documentNumber") };
  }
  if (view.column === DOCUMENT_TYPE_COLUMN) {
    return {
      ...view,
      label: t("patients.ecuador.documentType"),
      options: view.options.map((option) => ({
        ...option,
        label: ecuadorDocumentTypeLabel(t, option.value),
      })),
    };
  }
  if (view.column === "contact_phone") {
    return { ...view, label: t("patients.ecuador.contactPhone") };
  }
  if (view.column === "ecuador_dpa_birth") {
    return { ...view, label: t("patients.ecuador.placeOfBirth") };
  }
  if (view.column === "ecuador_dpa_residence") {
    return { ...view, label: t("patients.ecuador.placeOfResidence") };
  }
  return view;
}
