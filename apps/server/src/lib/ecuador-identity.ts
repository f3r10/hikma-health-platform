import {
  documentTypeFromRows,
  identityDocumentMessage,
  isDpaColumn,
  isDocumentTypeAttribute,
  placeError,
} from "@hikmahealth/ecuador";
import db from "@/db";

type AttributeRow = {
  attribute?: string | null;
  attribute_id?: string | null;
  string_value?: string | null;
  patient_id?: string | null;
  is_deleted?: boolean | number | null;
};

export class EcuadorIdentityError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "EcuadorIdentityError";
  }
}

function languageOf(language?: string): string {
  return language === "es" ? "es" : "en";
}

/** Reject a cédula that fails módulo 10, and a place that is not in the DPA. Passports skip the check digit. */
export function assertEcuadorAttributes(
  governmentId: string | null | undefined,
  attributes: AttributeRow[] | null | undefined,
  language?: string,
): void {
  const lang = languageOf(language);
  const rows = attributes ?? [];
  const documentType = rows.find((row) => isDocumentTypeAttribute(row));
  if (documentType) {
    const message = identityDocumentMessage(
      documentType.string_value,
      governmentId,
      lang,
    );
    if (message) throw new EcuadorIdentityError(message);
  }
  for (const row of rows) {
    if (!isDpaColumn(row.attribute)) continue;
    const message = placeError(row.string_value, lang);
    if (message) throw new EcuadorIdentityError(message);
  }
}

async function storedDocumentType(patientId: string): Promise<string> {
  const row = await db
    .selectFrom("patient_additional_attributes")
    .select("string_value")
    .where("patient_id", "=", patientId)
    .where("attribute", "=", "document_type")
    .where("is_deleted", "=", false)
    .executeTakeFirst();
  return row?.string_value ?? "";
}

/**
 * Check an edit. A new document type or number is taken from the payload;
 * the other half is read from the database when the edit doesn't include it.
 * Passports skip módulo 10. Place attributes must be official DPA codes.
 */
export async function assertEcuadorUpdate(args: {
  patientId: string;
  governmentId?: string | null;
  governmentIdProvided: boolean;
  attributes?: AttributeRow[] | null;
  language?: string;
}): Promise<void> {
  const lang = languageOf(args.language);
  const attributes = args.attributes ?? [];
  for (const row of attributes) {
    if (!isDpaColumn(row.attribute)) continue;
    const message = placeError(row.string_value, lang);
    if (message) throw new EcuadorIdentityError(message);
  }
  const documentFromPayload = attributes.find((row) =>
    isDocumentTypeAttribute(row),
  );
  if (!documentFromPayload && !args.governmentIdProvided) return;
  const documentType = documentFromPayload
    ? (documentFromPayload.string_value ?? "")
    : await storedDocumentType(args.patientId);
  const governmentId = args.governmentIdProvided
    ? args.governmentId
    : await storedGovernmentId(args.patientId);
  const message = identityDocumentMessage(documentType, governmentId, lang);
  if (message) throw new EcuadorIdentityError(message);
}

async function storedGovernmentId(patientId: string): Promise<string | null> {
  const row = await db
    .selectFrom("patients")
    .select("government_id")
    .where("id", "=", patientId)
    .executeTakeFirst();
  return row?.government_id ?? null;
}

/**
 * Validate a patient row from a mobile push. Document type may be in the
 * same push (attributes are applied after patients) or already stored.
 */
export async function ecuadorPatientPushError(
  patient: { id?: string | null; government_id?: string | null },
  pushedAttributes: AttributeRow[],
): Promise<string | null> {
  const patientId = String(patient.id ?? "");
  let documentType = documentTypeFromRows(
    pushedAttributes as Array<Record<string, unknown>>,
    patientId,
  );
  if (documentType === undefined && patientId) {
    documentType = await storedDocumentType(patientId);
  }
  return identityDocumentMessage(documentType ?? "", patient.government_id);
}

/** Validate one additional-attribute row from a mobile push. */
export async function ecuadorAttributePushError(
  attribute: AttributeRow,
  rejectedPatientIds: ReadonlySet<string>,
): Promise<string | null> {
  const patientId = String(attribute.patient_id ?? "");
  if (rejectedPatientIds.has(patientId)) {
    const exists = await db
      .selectFrom("patients")
      .select("id")
      .where("id", "=", patientId)
      .where("is_deleted", "=", false)
      .executeTakeFirst();
    if (!exists) return "Patient identity was rejected";
  }
  if (isDocumentTypeAttribute(attribute)) {
    const governmentId = await storedGovernmentId(patientId);
    const message = identityDocumentMessage(
      attribute.string_value,
      governmentId,
    );
    if (message) return message;
  }
  if (isDpaColumn(attribute.attribute)) {
    return placeError(attribute.string_value);
  }
  return null;
}
