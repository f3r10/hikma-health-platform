import { useState } from "react";
import { toast } from "sonner";
import {
  BIRTH_PLACE_COLUMN,
  CONTACT_PHONE_COLUMN,
  DOCUMENT_TYPE_COLUMN,
  RESIDENCE_PLACE_COLUMN,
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
  ecuadorIdentityMessage,
  ecuadorPlaceMessage,
} from "@/i18n/ecuador-admin";
import { useAppTranslation } from "@/i18n/use-app-translation";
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
  const { t } = useAppTranslation();
  const documentField = fieldByColumn(fields, DOCUMENT_TYPE_COLUMN);
  const phoneField = fieldByColumn(fields, CONTACT_PHONE_COLUMN);
  const birthField = fieldByColumn(fields, BIRTH_PLACE_COLUMN);
  const residenceField = fieldByColumn(fields, RESIDENCE_PLACE_COLUMN);
  const editable = Boolean(documentField);

  const stored = {
    documentType: readAttribute(patient, DOCUMENT_TYPE_COLUMN),
    contactPhone: readAttribute(patient, CONTACT_PHONE_COLUMN),
    birth: readAttribute(patient, BIRTH_PLACE_COLUMN),
    residence: readAttribute(patient, RESIDENCE_PLACE_COLUMN),
  };
  const hasStored = Object.values(stored).some((value) => value.length > 0);
  const [documentType, setDocumentType] = useState(stored.documentType);
  const [documentNumber, setDocumentNumber] = useState(
    patient.government_id ?? "",
  );
  const [contactPhone, setContactPhone] = useState(stored.contactPhone);
  const [birth, setBirth] = useState(stored.birth);
  const [residence, setResidence] = useState(stored.residence);
  const [saving, setSaving] = useState(false);

  if (!editable && !hasStored) return null;

  const save = async () => {
    const identity = ecuadorIdentityMessage(t, documentType, documentNumber);
    if (identity) {
      toast.error(identity);
      return;
    }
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
        string_value: documentType,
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
    ].filter((row): row is NonNullable<typeof row> => Boolean(row));

    setSaving(true);
    const result = await updatePatient({
      data: {
        id: patient.id,
        fields: { government_id: documentNumber },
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
                {t("patients.ecuador.documentNumber")}
              </Label>
              <Input
                id="ecuador-document-number"
                data-testid="ecuador-document-number"
                value={documentNumber}
                onChange={(event) => setDocumentNumber(event.target.value)}
              />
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
            <Button type="button" onClick={save} disabled={saving}>
              {saving
                ? t("patients.ecuador.saving")
                : t("common.buttons.save")}
            </Button>
          </>
        ) : (
          <dl className="space-y-2 text-sm">
            <Row
              label={t("patients.ecuador.documentType")}
              value={ecuadorDocumentTypeLabel(t, stored.documentType)}
            />
            <Row
              label={t("patients.ecuador.documentNumber")}
              value={patient.government_id ?? ""}
            />
            <Row
              label={t("patients.ecuador.contactPhone")}
              value={stored.contactPhone}
            />
            <Row
              label={t("patients.ecuador.placeOfBirth")}
              value={formatPlace(stored.birth)}
            />
            <Row
              label={t("patients.ecuador.placeOfResidence")}
              value={formatPlace(stored.residence)}
            />
          </dl>
        )}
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
