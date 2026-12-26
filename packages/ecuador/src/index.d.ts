export type CedulaErrorCode =
  | "length"
  | "province"
  | "third_digit"
  | "check_digit";

export type CedulaResult =
  | { ok: true }
  | { ok: false; code: CedulaErrorCode };

export function validateCedula(input: unknown): CedulaResult;

export function generateCedula(options?: {
  province?: string;
  thirdDigit?: number;
  serial?: string;
}): string;

export function normalizeDocumentType(value: unknown): string;

export function identityDocumentError(
  documentType: unknown,
  number: unknown,
): CedulaErrorCode | null;

export function identityDocumentMessage(
  documentType: unknown,
  number: unknown,
  language?: string,
): string | null;

export type IdentityClassification = {
  kind: "empty" | "cedula" | "passport";
  type: "" | "cedula" | "pasaporte";
  value: string;
  error: CedulaErrorCode | "required" | null;
};

export function classifyIdentityNumber(number: unknown): IdentityClassification;

export type DpaEntry = { code: string; name: string };
export type DpaParish = DpaEntry & { kind: string };
export type PlaceSelection = {
  province: string;
  canton: string;
  parish: string;
};

export function listProvinces(): DpaEntry[];
export function listCantons(provinceCode: string): DpaEntry[];
export function listParishes(cantonCode: string): DpaParish[];
export function parsePlace(value: unknown): PlaceSelection | null;
export function serializePlace(place: Partial<PlaceSelection> | null): string;
export function cascadePlace(
  current: unknown,
  level: "province" | "canton" | "parish",
  code: string,
): string;
export type PlaceErrorCode = "invalid" | "province" | "canton" | "parish";
export function placeErrorCode(value: unknown): PlaceErrorCode | null;
export function placeError(value: unknown, language?: string): string | null;
export function formatPlace(value: unknown): string;
export function dpaSource(): {
  title: string;
  authority: string;
  distributor: string;
  layer: string;
  versionDate: string;
  dpaYear: string;
  url: string;
  catalog: string;
  license: string;
  note: string;
  retrieved: string;
  rows: number;
};

export const DOCUMENT_TYPE_COLUMN: string;
export const CONTACT_PHONE_COLUMN: string;
export const BIRTH_PLACE_COLUMN: string;
export const RESIDENCE_PLACE_COLUMN: string;
export const ETHNICITY_COLUMN: string;
export const ECUADOR_ETHNICITY_COLUMN: string;
export const DOCUMENT_TYPE_FIELD_ID: string;
export const CONTACT_PHONE_FIELD_ID: string;
export const BIRTH_PLACE_FIELD_ID: string;
export const RESIDENCE_PLACE_FIELD_ID: string;
export const ETHNICITY_FIELD_ID: string;

export type EthnicityOption = {
  code: string;
  es: string;
  en: string;
  ar: string;
};
export const ECUADOR_ETHNICITY_OPTIONS: EthnicityOption[];
export function isEcuadorEthnicity(value: unknown): boolean;
export function ethnicityLabel(code: unknown, language?: string): string;

export function ecuadorRegistrationFields(): Array<Record<string, unknown>>;
export function mergeEcuadorRegistrationFields<T>(fields: T[]): T[];
export function ecuadorProfileEnabled(): boolean;
export function isDpaColumn(column: unknown): boolean;
export function isDocumentTypeAttribute(attribute: {
  attribute?: string | null;
  attribute_id?: string | null;
} | null | undefined): boolean;
export function documentTypeFromRows(
  rows: Array<Record<string, unknown>> | null | undefined,
  patientId: string,
): string | undefined;
