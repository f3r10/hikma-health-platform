export {
  validateCedula,
  generateCedula,
  normalizeDocumentType,
  identityDocumentError,
  identityDocumentMessage,
  classifyIdentityNumber,
} from "./cedula.js";

export {
  listProvinces,
  listCantons,
  listParishes,
  parsePlace,
  serializePlace,
  cascadePlace,
  placeError,
  placeErrorCode,
  formatPlace,
  dpaSource,
} from "./dpa.js";

export {
  ETHNICITY_COLUMN,
  ETHNICITY_FIELD_ID,
  ECUADOR_ETHNICITY_OPTIONS,
  isEcuadorEthnicity,
  ethnicityLabel,
} from "./ethnicity.js";

export {
  DOCUMENT_TYPE_COLUMN,
  CONTACT_PHONE_COLUMN,
  BIRTH_PLACE_COLUMN,
  RESIDENCE_PLACE_COLUMN,
  ETHNICITY_COLUMN as ECUADOR_ETHNICITY_COLUMN,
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
} from "./fields.js";
