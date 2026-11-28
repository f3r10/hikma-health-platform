/**
 * Ecuador registration fields are additional attributes, not patient columns.
 * They are merged into a clinic's form only when HIKMA_ECUADOR_PROFILE=1,
 * so other Hikma deployments keep the generic form.
 */

const DOCUMENT_TYPE_COLUMN = "document_type";
const CONTACT_PHONE_COLUMN = "contact_phone";
const BIRTH_PLACE_COLUMN = "ecuador_dpa_birth";
const RESIDENCE_PLACE_COLUMN = "ecuador_dpa_residence";

const DOCUMENT_TYPE_FIELD_ID = "c0ec0001-ec0a-4000-8000-000000000001";
const CONTACT_PHONE_FIELD_ID = "c0ec0002-ec0a-4000-8000-000000000002";
const BIRTH_PLACE_FIELD_ID = "c0ec0003-ec0a-4000-8000-000000000003";
const RESIDENCE_PLACE_FIELD_ID = "c0ec0004-ec0a-4000-8000-000000000004";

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

function ecuadorRegistrationFields() {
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
  ];
}

function mergeEcuadorRegistrationFields(fields) {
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

function ecuadorProfileEnabled() {
  const value =
    typeof process !== "undefined" && process.env
      ? process.env.HIKMA_ECUADOR_PROFILE
      : "";
  return value === "1" || value === "true";
}

function isDpaColumn(column) {
  return typeof column === "string" && DPA_COLUMNS.has(column);
}

function isDocumentTypeAttribute(attribute) {
  if (!attribute) return false;
  return (
    attribute.attribute === DOCUMENT_TYPE_COLUMN ||
    attribute.attribute_id === DOCUMENT_TYPE_FIELD_ID
  );
}

function documentTypeFromRows(rows, patientId) {
  if (!Array.isArray(rows)) return undefined;
  for (const row of rows) {
    if (!row || row.patient_id !== patientId) continue;
    if (row.is_deleted === true || row.is_deleted === 1) continue;
    if (isDocumentTypeAttribute(row)) return row.string_value ?? "";
  }
  return undefined;
}

module.exports = {
  DOCUMENT_TYPE_COLUMN,
  CONTACT_PHONE_COLUMN,
  BIRTH_PLACE_COLUMN,
  RESIDENCE_PLACE_COLUMN,
  DOCUMENT_TYPE_FIELD_ID,
  CONTACT_PHONE_FIELD_ID,
  BIRTH_PLACE_FIELD_ID,
  RESIDENCE_PLACE_FIELD_ID,
  ecuadorRegistrationFields,
  mergeEcuadorRegistrationFields,
  ecuadorProfileEnabled,
  isDpaColumn,
  isDocumentTypeAttribute,
  documentTypeFromRows,
};
