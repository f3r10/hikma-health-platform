import { useState } from "react";
import { toast } from "sonner";
import {
  BIRTH_PLACE_COLUMN,
  CONTACT_PHONE_COLUMN,
  DOCUMENT_TYPE_COLUMN,
  ECUADOR_ETHNICITY_OPTIONS,
  ETHNICITY_COLUMN,
  RESIDENCE_PLACE_COLUMN,
  classifyIdentityNumber,
  ethnicityLabel,
  formatPlace,
} from "@hikmahealth/ecuador";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ecuadorDocumentTypeLabel,
  ecuadorPlaceMessage,
} from "@/i18n/ecuador-admin";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { ageFromDateOfBirth } from "@/lib/ecuador-intake";
import { updatePatient } from "@/lib/server-functions/patients";
import type Patient from "@/models/patient";
import type PatientRegistrationForm from "@/models/patient-registration-form";
import { EcuadorDpaInputs } from "./EcuadorDpaInputs";

type AttributeValue = {
  attribute?: string;
  string_value?: string | null;
};

function readAttribute(
  patient: Patient.EncodedT,
  column: string,
): string {
  const attributes = patient.additional_attributes ?? {};
  for (const value of Object.values(attributes)) {
    const row = value as AttributeValue;
    if (row?.attribute === column) return row.string_value ?? "";
  }
  return "";
}

function fieldByColumn(
  fields: PatientRegistrationForm.Field[],
  column: string,
) {
  return fields.find(
    (field) => field.column === column && field.visible && !field.deleted,
  );
}

type EcuadorIdentityCardProps = {
  patient: Patient.EncodedT;
  fields: PatientRegistrationForm.Field[];
  onSaved: () => void;
};

/**
 * Shows and edits the Ecuador registration attributes on an existing patient.
 * Editing is offered when the registration form includes those fields
 * (HIKMA_ECUADOR_PROFILE=1). Stored values still display if the profile is off.
 */
export function EcuadorIdentityCard({
  patient,
  fields,
  onSaved,
}: EcuadorIdentityCardProps) {
  const { t, language } = useAppTranslation();
  const documentField = fieldByColumn(fields, DOCUMENT_TYPE_COLUMN);
  const phoneField = fieldByColumn(fields, CONTACT_PHONE_COLUMN);
  const birthField = fieldByColumn(fields, BIRTH_PLACE_COLUMN);
  const residenceField = fieldByColumn(fields, RESIDENCE_PLACE_COLUMN);
  const ethnicityField = fieldByColumn(fields, ETHNICITY_COLUMN);
  const editable = Boolean(documentField);

  const stored = {
    documentType: readAttribute(patient, DOCUMENT_TYPE_COLUMN),
    contactPhone: readAttribute(patient, CONTACT_PHONE_COLUMN),
    birth: readAttribute(patient, BIRTH_PLACE_COLUMN),
    residence: readAttribute(patient, RESIDENCE_PLACE_COLUMN),
    ethnicity: readAttribute(patient, ETHNICITY_COLUMN),
  };
  const hasStored = Object.values(stored).some((value) => value.length > 0);
  const [documentType, setDocumentType] = useState(stored.documentType);
  const [documentNumber, setDocumentNumber] = useState(
    patient.government_id ?? "",
  );
  const [contactPhone, setContactPhone] = useState(stored.contactPhone);
  const [birth, setBirth] = useState(stored.birth);
  const [residence, setResidence] = useState(stored.residence);
  const [ethnicity, setEthnicity] = useState(stored.ethnicity);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const dateOfBirth =
    typeof patient.date_of_birth === "string" ? patient.date_of_birth : "";
  const age = ageFromDateOfBirth(dateOfBirth);

  if (!editable && !hasStored) return null;

  const save = async () => {
    const classified = classifyIdentityNumber(documentNumber);
    if (classified.error && classified.error !== "required") {
      setIdentityError(t(`patients.ecuador.errors.${classified.error}`));
      return;
    }
    setIdentityError(null);
    const nextType = classified.type || documentType;
    const birthMessage = ecuadorPlaceMessage(t, birth);
    const residenceMessage = ecuadorPlaceMessage(t, residence);
    if (birthMessage || residenceMessage) {
      toast.error(birthMessage || residenceMessage || "");
      return;
    }
    const attributes = [
      documentField && {
        attribute_id: documentField.id,
        attribute: DOCUMENT_TYPE_COLUMN,
        string_value: nextType,
      },
      phoneField && {
        attribute_id: phoneField.id,
        attribute: CONTACT_PHONE_COLUMN,
        string_value: contactPhone,
      },
      birthField && {
        attribute_id: birthField.id,
        attribute: BIRTH_PLACE_COLUMN,
        string_value: birth,
      },
      residenceField && {
        attribute_id: residenceField.id,
        attribute: RESIDENCE_PLACE_COLUMN,
        string_value: residence,
      },
      ethnicityField && {
        attribute_id: ethnicityField.id,
        attribute: ETHNICITY_COLUMN,
        string_value: ethnicity,
      },
    ].filter((row): row is NonNullable<typeof row> => Boolean(row));

    setSaving(true);
    const result = await updatePatient({
      data: {
        id: patient.id,
        fields: { government_id: classified.value || documentNumber },
        additional_attributes: attributes,
      },
    });
    setSaving(false);
    if (!result.success) {
      toast.error(result.error);
      return;
    }
    toast.success(t("patients.ecuador.updated"));
    onSaved();
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg">
          {t("patients.ecuador.identityTitle")}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-4">
        <dl className="space-y-2 text-sm" data-testid="ecuador-intake-summary">
            <Row
              label={t("patients.ecuador.intake.givenNames")}
              value={patient.given_name ?? ""}
            />
            <Row
              label={t("patients.ecuador.intake.surnames")}
              value={patient.surname ?? ""}
            />
            <Row
              label={t("patients.ecuador.intake.identityNumber")}
              value={patient.government_id ?? ""}
            />
            <Row
              label={t("patients.ecuador.documentType")}
              value={ecuadorDocumentTypeLabel(t, stored.documentType)}
            />
            <Row
              label={t("patients.ecuador.intake.dateOfBirth")}
              value={dateOfBirth}
            />
            <Row
              label={t("patients.ecuador.intake.age")}
              value={age == null ? "" : String(age)}
            />
            <Row
              label={t("patients.ecuador.intake.sex")}
              value={
                patient.sex === "male"
                  ? t("patients.ecuador.intake.sexMale")
                  : patient.sex === "female"
                    ? t("patients.ecuador.intake.sexFemale")
                    : (patient.sex ?? "")
              }
            />
            <Row
              label={t("patients.ecuador.placeOfBirth")}
              value={formatPlace(stored.birth)}
            />
            <Row
              label={t("patients.ecuador.placeOfResidence")}
              value={formatPlace(stored.residence)}
            />
            <Row
              label={t("patients.ecuador.intake.ethnicity")}
              value={ethnicityLabel(stored.ethnicity, language)}
            />
            <Row
              label={t("patients.ecuador.intake.phone")}
              value={patient.phone ?? ""}
            />
            <Row
              label={t("patients.ecuador.contactPhone")}
              value={stored.contactPhone}
            />
          </dl>
        {editable ? (
          <>
            <div className="space-y-2">
              <Label>{t("patients.ecuador.documentType")}</Label>
              <Select
                value={documentType || undefined}
                onValueChange={setDocumentType}
              >
                <SelectTrigger
                  className="w-full"
                  data-testid="ecuador-document-type"
                >
                  <SelectValue
                    placeholder={t("patients.ecuador.documentPlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="cedula">
                    {t("patients.ecuador.cedula")}
                  </SelectItem>
                  <SelectItem value="pasaporte">
                    {t("patients.ecuador.passport")}
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="ecuador-document-number">
                {t("patients.ecuador.intake.identityNumber")}
              </Label>
              <Input
                id="ecuador-document-number"
                data-testid="ecuador-document-number"
                value={documentNumber}
                onChange={(event) => {
                  setDocumentNumber(event.target.value);
                  setIdentityError(null);
                }}
                aria-invalid={Boolean(identityError)}
              />
              {identityError ? (
                <p className="text-sm text-destructive" role="alert">
                  {identityError}
                </p>
              ) : null}
            </div>
            <div className="space-y-2">
              <Label htmlFor="ecuador-contact-phone">
                {t("patients.ecuador.contactPhone")}
              </Label>
              <Input
                id="ecuador-contact-phone"
                data-testid="ecuador-contact-phone"
                value={contactPhone}
                onChange={(event) => setContactPhone(event.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("patients.ecuador.placeOfBirth")}</Label>
              <EcuadorDpaInputs
                value={birth}
                testId="ecuador-birth"
                onChange={setBirth}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("patients.ecuador.placeOfResidence")}</Label>
              <EcuadorDpaInputs
                value={residence}
                testId="ecuador-residence"
                onChange={setResidence}
              />
            </div>
            <div className="space-y-2">
              <Label>{t("patients.ecuador.intake.ethnicity")}</Label>
              <Select
                value={ethnicity || undefined}
                onValueChange={setEthnicity}
              >
                <SelectTrigger
                  className="w-full"
                  data-testid="ecuador-ethnicity"
                >
                  <SelectValue
                    placeholder={t("patients.ecuador.intake.ethnicityPlaceholder")}
                  />
                </SelectTrigger>
                <SelectContent>
                  {ECUADOR_ETHNICITY_OPTIONS.map((option) => (
                    <SelectItem key={option.code} value={option.code}>
                      {ethnicityLabel(option.code, language)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <Button type="button" onClick={save} disabled={saving}>
              {saving
                ? t("patients.ecuador.saving")
                : t("common.buttons.save")}
            </Button>
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="font-medium text-right">{value || "—"}</dd>
    </div>
  );
}
