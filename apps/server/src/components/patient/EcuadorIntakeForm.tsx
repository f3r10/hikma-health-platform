import { useMemo, useState } from "react";
import { v1 as uuidv1 } from "uuid";
import {
  BIRTH_PLACE_COLUMN,
  BIRTH_PLACE_FIELD_ID,
  CONTACT_PHONE_COLUMN,
  CONTACT_PHONE_FIELD_ID,
  DOCUMENT_TYPE_COLUMN,
  DOCUMENT_TYPE_FIELD_ID,
  ECUADOR_ETHNICITY_OPTIONS,
  ETHNICITY_COLUMN,
  ETHNICITY_FIELD_ID,
  RESIDENCE_PLACE_COLUMN,
  RESIDENCE_PLACE_FIELD_ID,
  classifyIdentityNumber,
} from "@hikmahealth/ecuador";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EcuadorDpaInputs } from "@/components/patient/EcuadorDpaInputs";
import { useAppTranslation } from "@/i18n/use-app-translation";
import {
  ageFromDateOfBirth,
  mapIntakeSex,
  validateEcuadorIntake,
  type EcuadorIntakeValues,
  type IntakeErrorCode,
  type IntakeErrors,
  type IntakeField,
} from "@/lib/ecuador-intake";

const EMPTY: EcuadorIntakeValues = {
  givenName: "",
  surname: "",
  identityNumber: "",
  dateOfBirth: "",
  sex: "",
  birthPlace: "",
  residencePlace: "",
  ethnicity: "",
  phone: "",
  contactPhone: "",
};

type RegisterPayload = {
  patient: {
    id: string;
    given_name: string;
    surname: string;
    date_of_birth: string;
    sex: "male" | "female" | null;
    phone: string;
    government_id: string;
    primary_clinic_id: string;
    additional_data: Record<string, never>;
    metadata: Record<string, never>;
  };
  additional_attributes: Array<{
    attribute_id: string;
    attribute: string;
    string_value: string;
  }>;
};

type EcuadorIntakeFormProps = {
  clinicId: string | null;
  registerPatient: (payload: RegisterPayload) => Promise<{ patientId: string }>;
  onRegistered: (patientId: string) => void;
};

function FieldError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p className="text-sm text-destructive" role="alert">
      {message}
    </p>
  );
}

export function EcuadorIntakeForm({
  clinicId,
  registerPatient,
  onRegistered,
}: EcuadorIntakeFormProps) {
  const { t, language } = useAppTranslation();
  const [values, setValues] = useState<EcuadorIntakeValues>(EMPTY);
  const [errors, setErrors] = useState<IntakeErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const age = useMemo(
    () => ageFromDateOfBirth(values.dateOfBirth),
    [values.dateOfBirth],
  );

  const setField = (field: IntakeField, value: string) => {
    setValues((current) => ({ ...current, [field]: value }));
    setErrors((current) => {
      if (!current[field]) return current;
      const next = { ...current };
      delete next[field];
      return next;
    });
  };

  const messageFor = (field: IntakeField, code: IntakeErrorCode | undefined) => {
    if (!code) return null;
    if (field === "identityNumber" && code !== "required") {
      return t(`patients.ecuador.errors.${code}`);
    }
    if (
      (field === "birthPlace" || field === "residencePlace") &&
      code !== "required"
    ) {
      if (code === "invalid") return t("patients.ecuador.errors.placeInvalid");
      if (code === "province") return t("patients.ecuador.errors.placeProvince");
      if (code === "canton") return t("patients.ecuador.errors.placeCanton");
      if (code === "parish") return t("patients.ecuador.errors.placeParish");
    }
    if (code === "future") return t("patients.ecuador.intake.errors.futureDob");
    if (code === "sex") return t("patients.ecuador.intake.errors.sex");
    if (code === "ethnicity") return t("patients.ecuador.intake.errors.ethnicity");
    return t("patients.ecuador.intake.errors.required");
  };

  const onIdentityBlur = () => {
    const identity = classifyIdentityNumber(values.identityNumber);
    if (!identity.error || identity.error === "required") return;
    setErrors((current) => ({ ...current, identityNumber: identity.error! }));
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    const nextErrors = validateEcuadorIntake(values);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;
    if (!clinicId) {
      setSubmitError(t("patients.ecuador.intake.errors.brigade"));
      return;
    }

    const identity = classifyIdentityNumber(values.identityNumber);
    const sex = mapIntakeSex(values.sex);
    const patientId = uuidv1();
    setSubmitting(true);
    try {
      const result = await registerPatient({
        patient: {
          id: patientId,
          given_name: values.givenName.trim(),
          surname: values.surname.trim(),
          date_of_birth: values.dateOfBirth,
          sex,
          phone: values.phone.trim(),
          government_id: identity.value,
          primary_clinic_id: clinicId,
          additional_data: {},
          metadata: {},
        },
        additional_attributes: [
          {
            attribute_id: DOCUMENT_TYPE_FIELD_ID,
            attribute: DOCUMENT_TYPE_COLUMN,
            string_value: identity.type,
          },
          {
            attribute_id: CONTACT_PHONE_FIELD_ID,
            attribute: CONTACT_PHONE_COLUMN,
            string_value: values.contactPhone.trim(),
          },
          {
            attribute_id: BIRTH_PLACE_FIELD_ID,
            attribute: BIRTH_PLACE_COLUMN,
            string_value: values.birthPlace,
          },
          {
            attribute_id: RESIDENCE_PLACE_FIELD_ID,
            attribute: RESIDENCE_PLACE_COLUMN,
            string_value: values.residencePlace,
          },
          {
            attribute_id: ETHNICITY_FIELD_ID,
            attribute: ETHNICITY_COLUMN,
            string_value: values.ethnicity,
          },
        ],
      });
      onRegistered(result.patientId);
    } catch {
      setSubmitError(t("patients.registration.failed"));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form
      onSubmit={submit}
      className="mx-auto max-w-xl space-y-4 pb-8"
      data-testid="ecuador-intake-form"
      noValidate
    >
      <div>
        <h1 className="text-2xl font-semibold">
          {t("patients.ecuador.intake.title")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("patients.ecuador.intake.description")}
        </p>
      </div>

      <div className="space-y-2">
        <Label htmlFor="intake-given-name">
          {t("patients.ecuador.intake.givenNames")}
        </Label>
        <Input
          id="intake-given-name"
          data-testid="intake-given-name"
          value={values.givenName}
          onChange={(event) => setField("givenName", event.target.value)}
        />
        <FieldError message={messageFor("givenName", errors.givenName)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="intake-surname">
          {t("patients.ecuador.intake.surnames")}
        </Label>
        <Input
          id="intake-surname"
          data-testid="intake-surname"
          value={values.surname}
          onChange={(event) => setField("surname", event.target.value)}
        />
        <FieldError message={messageFor("surname", errors.surname)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="intake-identity">
          {t("patients.ecuador.intake.identityNumber")}
        </Label>
        <Input
          id="intake-identity"
          data-testid="intake-identity"
          value={values.identityNumber}
          onChange={(event) => setField("identityNumber", event.target.value)}
          onBlur={onIdentityBlur}
          aria-invalid={Boolean(errors.identityNumber)}
        />
        <p className="text-xs text-muted-foreground">
          {t("patients.ecuador.intake.identityHint")}
        </p>
        <FieldError
          message={messageFor("identityNumber", errors.identityNumber)}
        />
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Label htmlFor="intake-dob">
            {t("patients.ecuador.intake.dateOfBirth")}
          </Label>
          <Input
            id="intake-dob"
            data-testid="intake-dob"
            type="date"
            value={values.dateOfBirth}
            onChange={(event) => setField("dateOfBirth", event.target.value)}
          />
          <FieldError message={messageFor("dateOfBirth", errors.dateOfBirth)} />
        </div>
        <div className="space-y-2">
          <Label htmlFor="intake-age">{t("patients.ecuador.intake.age")}</Label>
          <Input
            id="intake-age"
            data-testid="intake-age"
            value={age == null ? "" : String(age)}
            readOnly
            aria-readonly="true"
          />
        </div>
      </div>

      <div className="space-y-2">
        <Label>{t("patients.ecuador.intake.sex")}</Label>
        <Select
          value={values.sex || undefined}
          onValueChange={(value) => setField("sex", value)}
        >
          <SelectTrigger className="w-full" data-testid="intake-sex">
            <SelectValue placeholder={t("patients.ecuador.intake.sexPlaceholder")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="male">
              {t("patients.ecuador.intake.sexMale")}
            </SelectItem>
            <SelectItem value="female">
              {t("patients.ecuador.intake.sexFemale")}
            </SelectItem>
          </SelectContent>
        </Select>
        <FieldError message={messageFor("sex", errors.sex)} />
      </div>

      <div className="space-y-2">
        <Label>{t("patients.ecuador.placeOfBirth")}</Label>
        <EcuadorDpaInputs
          value={values.birthPlace}
          testId="intake-birth"
          onChange={(next) => setField("birthPlace", next)}
        />
        <FieldError message={messageFor("birthPlace", errors.birthPlace)} />
      </div>

      <div className="space-y-2">
        <Label>{t("patients.ecuador.placeOfResidence")}</Label>
        <EcuadorDpaInputs
          value={values.residencePlace}
          testId="intake-residence"
          onChange={(next) => setField("residencePlace", next)}
        />
        <FieldError
          message={messageFor("residencePlace", errors.residencePlace)}
        />
      </div>

      <div className="space-y-2">
        <Label>{t("patients.ecuador.intake.ethnicity")}</Label>
        <Select
          value={values.ethnicity || undefined}
          onValueChange={(value) => setField("ethnicity", value)}
        >
          <SelectTrigger className="w-full" data-testid="intake-ethnicity">
            <SelectValue
              placeholder={t("patients.ecuador.intake.ethnicityPlaceholder")}
            />
          </SelectTrigger>
          <SelectContent>
            {ECUADOR_ETHNICITY_OPTIONS.map((option) => (
              <SelectItem key={option.code} value={option.code}>
                {language === "en"
                  ? option.en
                  : language === "ar"
                    ? option.ar
                    : option.es}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <FieldError message={messageFor("ethnicity", errors.ethnicity)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="intake-phone">{t("patients.ecuador.intake.phone")}</Label>
        <Input
          id="intake-phone"
          data-testid="intake-phone"
          value={values.phone}
          onChange={(event) => setField("phone", event.target.value)}
        />
        <FieldError message={messageFor("phone", errors.phone)} />
      </div>

      <div className="space-y-2">
        <Label htmlFor="intake-contact-phone">
          {t("patients.ecuador.contactPhone")}
        </Label>
        <Input
          id="intake-contact-phone"
          data-testid="intake-contact-phone"
          value={values.contactPhone}
          onChange={(event) => setField("contactPhone", event.target.value)}
        />
        <FieldError
          message={messageFor("contactPhone", errors.contactPhone)}
        />
      </div>

      {submitError ? (
        <p className="text-sm text-destructive" role="alert">
          {submitError}
        </p>
      ) : null}

      <Button type="submit" disabled={submitting} data-testid="intake-submit">
        {submitting
          ? t("patients.registration.submitting")
          : t("patients.ecuador.intake.submit")}
      </Button>
    </form>
  );
}
