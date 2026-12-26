import {
  classifyIdentityNumber,
  isEcuadorEthnicity,
  placeErrorCode,
  type CedulaErrorCode,
  type PlaceErrorCode,
} from "@hikmahealth/ecuador";

export type IntakeSex = "male" | "female";

export type EcuadorIntakeValues = {
  givenName: string;
  surname: string;
  identityNumber: string;
  dateOfBirth: string;
  sex: string;
  birthPlace: string;
  residencePlace: string;
  ethnicity: string;
  phone: string;
  contactPhone: string;
};

export type IntakeField =
  | "givenName"
  | "surname"
  | "identityNumber"
  | "dateOfBirth"
  | "sex"
  | "birthPlace"
  | "residencePlace"
  | "ethnicity"
  | "phone"
  | "contactPhone";

export type IntakeErrorCode =
  | "required"
  | "sex"
  | "ethnicity"
  | "future"
  | CedulaErrorCode
  | PlaceErrorCode;

export type IntakeErrors = Partial<Record<IntakeField, IntakeErrorCode>>;

const CIVIL_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Completed years from a civil date of birth. Returns null when the date is
 * missing, malformed, or in the future relative to `today`.
 */
export function ageFromDateOfBirth(
  dateOfBirth: string,
  today: Date = new Date(),
): number | null {
  if (!CIVIL_DATE.test(dateOfBirth)) return null;
  const [year, month, day] = dateOfBirth.split("-").map(Number);
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  let age = today.getFullYear() - year;
  const monthNow = today.getMonth() + 1;
  const dayNow = today.getDate();
  if (monthNow < month || (monthNow === month && dayNow < day)) age -= 1;
  return age >= 0 ? age : null;
}

export function mapIntakeSex(value: string): IntakeSex | null {
  if (value === "male" || value === "female") return value;
  return null;
}

export function validateEcuadorIntake(
  values: EcuadorIntakeValues,
  today: Date = new Date(),
): IntakeErrors {
  const errors: IntakeErrors = {};
  if (!values.givenName.trim()) errors.givenName = "required";
  if (!values.surname.trim()) errors.surname = "required";

  const identity = classifyIdentityNumber(values.identityNumber);
  if (identity.error) errors.identityNumber = identity.error;

  if (!values.dateOfBirth.trim()) {
    errors.dateOfBirth = "required";
  } else if (ageFromDateOfBirth(values.dateOfBirth, today) == null) {
    errors.dateOfBirth = "future";
  }

  if (!mapIntakeSex(values.sex)) errors.sex = values.sex ? "sex" : "required";

  if (!values.birthPlace.trim()) errors.birthPlace = "required";
  else {
    const place = placeErrorCode(values.birthPlace);
    if (place) errors.birthPlace = place;
  }

  if (!values.residencePlace.trim()) errors.residencePlace = "required";
  else {
    const place = placeErrorCode(values.residencePlace);
    if (place) errors.residencePlace = place;
  }

  if (!values.ethnicity.trim()) errors.ethnicity = "required";
  else if (!isEcuadorEthnicity(values.ethnicity)) errors.ethnicity = "ethnicity";

  if (!values.phone.trim()) errors.phone = "required";
  if (!values.contactPhone.trim()) errors.contactPhone = "required";

  return errors;
}
