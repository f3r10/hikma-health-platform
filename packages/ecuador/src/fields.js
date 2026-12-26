/**
 * Ecuador registration fields are additional attributes, not patient columns.
 * They are merged into a clinic's form only when HIKMA_ECUADOR_PROFILE=1,
 * so other Hikma deployments keep the generic form.
 */

import {
  ECUADOR_ETHNICITY_OPTIONS,
  ETHNICITY_COLUMN,
  ETHNICITY_FIELD_ID,
} from "./ethnicity.js";

export const DOCUMENT_TYPE_COLUMN = "document_type";
export const CONTACT_PHONE_COLUMN = "contact_phone";
export const BIRTH_PLACE_COLUMN = "ecuador_dpa_birth";
export const RESIDENCE_PLACE_COLUMN = "ecuador_dpa_residence";
export { ETHNICITY_COLUMN, ETHNICITY_FIELD_ID };

export const DOCUMENT_TYPE_FIELD_ID = "c0ec0001-ec0a-4000-8000-000000000001";
export const CONTACT_PHONE_FIELD_ID = "c0ec0002-ec0a-4000-8000-000000000002";
export const BIRTH_PLACE_FIELD_ID = "c0ec0003-ec0a-4000-8000-000000000003";
export const RESIDENCE_PLACE_FIELD_ID = "c0ec0004-ec0a-4000-8000-000000000004";

const DPA_COLUMNS = new Set([BIRTH_PLACE_COLUMN, RESIDENCE_PLACE_COLUMN]);

function field(partial) {
  return {
    baseField: false,
    options: [],
    visible: true,
    unique: false,
    required: false,
    deleted: false,
    showsInSummary: true,
    isSearchField: false,
    ...partial,
  };
}

export function ecuadorRegistrationFields() {
  return [
    field({
      id: DOCUMENT_TYPE_FIELD_ID,
      column: DOCUMENT_TYPE_COLUMN,
      position: 40,
      fieldType: "select",
      required: true,
      label: {
        en: "Document type",
        es: "Tipo de documento",
        ar: "نوع الوثيقة",
      },
      options: [
        { en: "cedula", es: "Cédula", ar: "بطاقة هوية" },
        { en: "pasaporte", es: "Pasaporte", ar: "جواز سفر" },
      ],
    }),
    field({
      id: CONTACT_PHONE_FIELD_ID,
      column: CONTACT_PHONE_COLUMN,
      position: 41,
      fieldType: "text",
      label: {
        en: "Contact phone",
        es: "Teléfono de contacto",
        ar: "هاتف الاتصال",
      },
    }),
    field({
      id: BIRTH_PLACE_FIELD_ID,
      column: BIRTH_PLACE_COLUMN,
      position: 42,
      fieldType: "text",
      label: {
        en: "Place of birth",
        es: "Lugar de nacimiento",
        ar: "مكان الولادة",
      },
    }),
    field({
      id: RESIDENCE_PLACE_FIELD_ID,
      column: RESIDENCE_PLACE_COLUMN,
      position: 43,
      fieldType: "text",
      label: {
        en: "Place of residence",
        es: "Lugar de residencia",
        ar: "مكان الإقامة",
      },
    }),
    field({
      id: ETHNICITY_FIELD_ID,
      column: ETHNICITY_COLUMN,
      position: 44,
      fieldType: "select",
      required: true,
      label: {
        en: "Ethnicity",
        es: "Etnia",
        ar: "العرق",
      },
      options: ECUADOR_ETHNICITY_OPTIONS.map((option) => ({
        en: option.code,
        es: option.es,
        ar: option.ar,
      })),
    }),
  ];
}

export function mergeEcuadorRegistrationFields(fields) {
  const list = Array.isArray(fields) ? fields : [];
  const present = new Set(list.map((item) => item.id));
  const merged = list.map((item) => {
    if (
      item.column === "government_id" &&
      item.label &&
      item.label.en === "Government ID"
    ) {
      return {
        ...item,
        label: {
          ...item.label,
          en: "Document number",
          es: "Número de documento",
          ar: "رقم الوثيقة",
        },
      };
    }
    return item;
  });
  for (const extra of ecuadorRegistrationFields()) {
    if (!present.has(extra.id)) merged.push(extra);
  }
  return merged.sort((a, b) => a.position - b.position);
}

export function ecuadorProfileEnabled() {
  const value =
    typeof process !== "undefined" && process.env
      ? process.env.HIKMA_ECUADOR_PROFILE
      : "";
  return value === "1" || value === "true";
}

export function isDpaColumn(column) {
  return typeof column === "string" && DPA_COLUMNS.has(column);
}

export function isDocumentTypeAttribute(attribute) {
  if (!attribute) return false;
  return (
    attribute.attribute === DOCUMENT_TYPE_COLUMN ||
    attribute.attribute_id === DOCUMENT_TYPE_FIELD_ID
  );
}

export function documentTypeFromRows(rows, patientId) {
  if (!Array.isArray(rows)) return undefined;
  for (const row of rows) {
    if (!row || row.patient_id !== patientId) continue;
    if (row.is_deleted === true || row.is_deleted === 1) continue;
    if (isDocumentTypeAttribute(row)) return row.string_value ?? "";
  }
  return undefined;
}
