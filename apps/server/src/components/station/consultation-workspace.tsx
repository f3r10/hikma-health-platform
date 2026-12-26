import { SelectInput } from "@/components/select-input";
import { EventFormRenderer } from "@/components/station/event-form-renderer";
import { StationBmiReadout } from "@/components/station/station-bmi-readout";
import { StationHandoffDialog } from "@/components/station/station-handoff-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { canEditConsultationEvent } from "@/lib/consultation-event-auth";
import {
  type EventFormDataItem,
  eventFormValuesFromFormData,
  formatFormDataValue,
  missingRequiredEventFields,
  summarizeFormData,
} from "@/lib/event-form-data";
import { completeStationSpecialty } from "@/lib/server-functions/station";
import {
  saveStationConsultationEvent,
  saveStationConsultationPrescription,
  updateStationConsultationEvent,
} from "@/lib/server-functions/station-consultation";
import type { ConsultationWorkspace } from "@/lib/station-consultation";
import type { RemainingVisitArea } from "@/lib/station-flow";
import { safeJSONParse } from "@/lib/utils";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { toast } from "sonner";

type Props = {
  clinicId: string;
  departmentId: string;
  workspace: ConsultationWorkspace;
  viewer: {
    userId: string | null;
    role: string | null;
  };
};

function vitalValue(vitals: Record<string, unknown> | null, key: string) {
  if (!vitals) return "—";
  const value = vitals[key];
  return value === null || value === undefined || value === ""
    ? "—"
    : String(value);
}

export function ConsultationWorkspaceView({
  clinicId,
  departmentId,
  workspace,
  viewer,
}: Props) {
  const { t, formatDate } = useAppTranslation();
  const router = useRouter();
  const navigate = useNavigate();
  const clinicSearch = { clinicId };
  const patientName =
    `${workspace.patient.givenName ?? ""} ${workspace.patient.surname ?? ""}`.trim() ||
    t("station.specialty.unknownPatient");

  const [formId, setFormId] = useState(workspace.eventForms[0]?.id ?? "");
  const selectedForm = useMemo(
    () => workspace.eventForms.find((form) => form.id === formId) ?? null,
    [formId, workspace.eventForms],
  );
  const [values, setValues] = useState<Record<string, unknown>>({});
  const [savingForm, setSavingForm] = useState(false);
  const [editingEventId, setEditingEventId] = useState<string | null>(null);

  const [drugId, setDrugId] = useState(workspace.drugs[0]?.id ?? "");
  const [dosage, setDosage] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [rxNotes, setRxNotes] = useState("");
  const [savingRx, setSavingRx] = useState(false);
  const [markingDone, setMarkingDone] = useState(false);
  const [handoffAreas, setHandoffAreas] = useState<RemainingVisitArea[] | null>(
    null,
  );

  const alreadyDone =
    workspace.appointment.status === "completed" ||
    workspace.appointment.departmentStatus === "completed";

  return (
    <div className="flex flex-col gap-6 py-6">
      <StationHandoffDialog
        areas={handoffAreas}
        onConfirm={() => {
          setHandoffAreas(null);
          void navigate({
            to: "/app/station/specialty/$departmentId",
            params: { departmentId },
            search: clinicSearch,
          });
        }}
      />
      <div className="flex flex-col gap-2">
        <Link
          to="/app/station/specialty/$departmentId"
          params={{ departmentId }}
          search={clinicSearch}
          className="text-sm text-muted-foreground underline"
        >
          {t("station.consult.backToQueue")}
        </Link>
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold">
            {t("station.consult.title", { name: patientName })}
          </h1>
          {alreadyDone && (
            <Badge variant="secondary">
              {t("station.consult.completedBadge")}
            </Badge>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {t("station.consult.description")}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{patientName}</CardTitle>
          <CardDescription>
            {[
              workspace.patient.dateOfBirth
                ? t("station.consult.dateOfBirth", {
                    date: workspace.patient.dateOfBirth,
                  })
                : null,
              workspace.patient.sex,
              workspace.patient.phone,
            ]
              .filter(Boolean)
              .join(" · ")}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-2">
          <Button asChild variant="outline" size="sm">
            <Link to="/app/patients/$id" params={{ id: workspace.patient.id }}>
              {t("station.specialty.openChart")}
            </Link>
          </Button>
          <Button
            size="sm"
            disabled={alreadyDone || markingDone}
            onClick={async () => {
              setMarkingDone(true);
              try {
                const result = await completeStationSpecialty({
                  data: {
                    appointmentId: workspace.appointment.appointmentId,
                    clinicId,
                    departmentId,
                  },
                });
                if (result.remainingAreas.length > 0) {
                  setHandoffAreas(result.remainingAreas);
                } else {
                  toast.success(t("station.specialty.markedDone"));
                }
                await router.invalidate();
              } catch {
                toast.error(t("station.specialty.markDoneFailed"));
              } finally {
                setMarkingDone(false);
              }
            }}
          >
            {alreadyDone
              ? t("station.consult.alreadyDone")
              : markingDone
                ? t("station.specialty.markingDone")
                : t("station.specialty.markDone")}
          </Button>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("station.consult.vitalsTitle")}</CardTitle>
          <CardDescription>
            {workspace.vitals
              ? t("station.consult.vitalsDescription")
              : t("station.consult.noVitals")}
          </CardDescription>
        </CardHeader>
        {workspace.vitals && (
          <CardContent className="grid grid-cols-2 gap-3 md:grid-cols-4">
            <Vital
              label={t("station.triage.systolic")}
              value={vitalValue(workspace.vitals, "systolic_bp")}
            />
            <Vital
              label={t("station.triage.diastolic")}
              value={vitalValue(workspace.vitals, "diastolic_bp")}
            />
            <Vital
              label={t("station.triage.heartRate")}
              value={vitalValue(workspace.vitals, "heart_rate")}
            />
            <Vital
              label={t("station.triage.temperature")}
              value={vitalValue(workspace.vitals, "temperature_celsius")}
            />
            <Vital
              label={t("station.triage.oxygen")}
              value={vitalValue(workspace.vitals, "oxygen_saturation")}
            />
            <Vital
              label={t("station.triage.respiratoryRate")}
              value={vitalValue(workspace.vitals, "respiratory_rate")}
            />
            <Vital
              label={t("station.triage.weight")}
              value={vitalValue(workspace.vitals, "weight_kg")}
            />
            <Vital
              label={t("station.triage.height")}
              value={vitalValue(workspace.vitals, "height_cm")}
            />
            <div className="col-span-2 md:col-span-4">
              <StationBmiReadout
                storedBmi={workspace.vitals.bmi}
                heightCm={workspace.vitals.height_cm}
                weightKg={workspace.vitals.weight_kg}
                dateOfBirth={workspace.patient.dateOfBirth}
                sex={workspace.patient.sex}
                asOf={
                  typeof workspace.vitals.timestamp === "string" ||
                  workspace.vitals.timestamp instanceof Date
                    ? workspace.vitals.timestamp
                    : null
                }
              />
            </div>
          </CardContent>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>{t("station.consult.eventsTitle")}</CardTitle>
            <CardDescription>
              {workspace.events.length === 0
                ? t("station.consult.noEvents")
                : t("station.consult.eventsCount", {
                    count: workspace.events.length,
                  })}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {workspace.events.map((event) => {
              const canEdit = canEditConsultationEvent({
                role: viewer.role,
                userId: viewer.userId,
                recordedByUserId: event.recordedByUserId,
              });
              return (
                <div key={event.id} className="rounded-lg border p-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-medium">
                        {event.eventType || t("station.consult.untitledEvent")}
                      </div>
                      <div className="text-sm text-muted-foreground">
                        {formatDate(event.createdAt, "p")}
                      </div>
                    </div>
                    {canEdit ? (
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => {
                          const form =
                            workspace.eventForms.find(
                              (row) => row.id === event.formId,
                            ) ?? null;
                          if (!form) return;
                          setEditingEventId(event.id);
                          setFormId(form.id);
                          setValues(
                            eventFormValuesFromFormData(event.formData),
                          );
                        }}
                      >
                        {t("station.consult.editEvent")}
                      </Button>
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        {t("station.consult.readOnlyEvent")}
                      </span>
                    )}
                  </div>
                  <EventFormDataSummary formData={event.formData} />
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>{t("station.consult.prescriptionsTitle")}</CardTitle>
            <CardDescription>
              {workspace.prescriptions.length === 0
                ? t("station.consult.noPrescriptions")
                : t("station.consult.prescriptionsCount", {
                    count: workspace.prescriptions.length,
                  })}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-3">
            {workspace.prescriptions.map((prescription) => (
              <div key={prescription.id} className="rounded-lg border p-3">
                <div className="font-medium">
                  {t("station.pharmacy.pending")} ·{" "}
                  {formatDate(prescription.prescribedAt, "p")}
                </div>
                {prescription.items.map((item) => (
                  <div key={item.id} className="text-sm">
                    {item.drugName ?? item.drugId} · {item.dosageInstructions} ·{" "}
                    {item.quantityPrescribed}
                  </div>
                ))}
              </div>
            ))}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("station.consult.eventFormTitle")}</CardTitle>
          <CardDescription>
            {editingEventId
              ? t("station.consult.editingEvent")
              : t("station.consult.eventFormDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-4">
          {workspace.eventForms.length === 0 ? (
            <p>{t("station.consult.noEventForms")}</p>
          ) : (
            <>
              <SelectInput
                label={t("station.consult.pickForm")}
                data={workspace.eventForms.map((form) => ({
                  label: form.name,
                  value: form.id,
                }))}
                value={formId}
                disabled={Boolean(editingEventId)}
                onChange={(next) => {
                  if (editingEventId) return;
                  setFormId(next ?? "");
                  setValues({});
                }}
              />
              {selectedForm && (
                <EventFormRenderer
                  fields={selectedForm.formFields}
                  values={values}
                  onChange={(fieldId, value) =>
                    setValues((prev) => ({ ...prev, [fieldId]: value }))
                  }
                />
              )}
              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  disabled={!selectedForm || savingForm}
                  onClick={async () => {
                    if (!selectedForm) return;
                    const missing = missingRequiredEventFields(
                      selectedForm.formFields,
                      values,
                    );
                    if (missing.length > 0) {
                      toast.error(
                        t("station.consult.eventRequired", {
                          fields: missing.join(", "),
                        }),
                      );
                      return;
                    }
                    setSavingForm(true);
                    try {
                      if (editingEventId) {
                        await updateStationConsultationEvent({
                          data: {
                            clinicId,
                            departmentId,
                            appointmentId: workspace.appointment.appointmentId,
                            eventId: editingEventId,
                            values,
                          },
                        });
                        toast.success(t("station.consult.eventUpdated"));
                        setEditingEventId(null);
                      } else {
                        await saveStationConsultationEvent({
                          data: {
                            clinicId,
                            departmentId,
                            appointmentId: workspace.appointment.appointmentId,
                            formId: selectedForm.id,
                            values,
                          },
                        });
                        toast.success(t("station.consult.eventSaved"));
                      }
                      setValues({});
                      await router.invalidate();
                    } catch (error) {
                      const forbidden =
                        error instanceof Error &&
                        error.message.includes("Forbidden");
                      toast.error(
                        editingEventId
                          ? forbidden
                            ? t("station.consult.eventUpdateForbidden")
                            : t("station.consult.eventUpdateFailed")
                          : t("station.consult.eventSaveFailed"),
                      );
                    } finally {
                      setSavingForm(false);
                    }
                  }}
                >
                  {savingForm
                    ? editingEventId
                      ? t("station.consult.savingChanges")
                      : t("station.consult.savingEvent")
                    : editingEventId
                      ? t("station.consult.saveChanges")
                      : t("station.consult.saveEvent")}
                </Button>
                {editingEventId && (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={savingForm}
                    onClick={() => {
                      setEditingEventId(null);
                      setValues({});
                    }}
                  >
                    {t("station.consult.cancelEdit")}
                  </Button>
                )}
              </div>
            </>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>{t("station.consult.prescriptionTitle")}</CardTitle>
          <CardDescription>
            {t("station.consult.prescriptionDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {workspace.drugs.length === 0 ? (
            <p>{t("station.consult.noDrugs")}</p>
          ) : (
            <>
              <SelectInput
                label={t("prescriptions.form.medication")}
                data={workspace.drugs.map((drug) => ({
                  label: drug.brandName
                    ? `${drug.genericName} (${drug.brandName})`
                    : drug.genericName,
                  value: drug.id,
                }))}
                value={drugId}
                onChange={(next) => setDrugId(next ?? "")}
              />
              <div className="grid gap-1">
                <Label>{t("prescriptions.form.dosageInstructions")}</Label>
                <Textarea
                  value={dosage}
                  onChange={(event) => setDosage(event.target.value)}
                  placeholder={t("prescriptions.form.dosagePlaceholder")}
                />
              </div>
              <Input
                type="number"
                label={t("prescriptions.form.quantity")}
                value={quantity}
                onChange={(event) => setQuantity(event.target.value)}
              />
              <div className="grid gap-1">
                <Label>{t("prescriptions.form.notes")}</Label>
                <Textarea
                  value={rxNotes}
                  onChange={(event) => setRxNotes(event.target.value)}
                  placeholder={t("prescriptions.form.notesPlaceholder")}
                />
              </div>
              <Button
                disabled={
                  savingRx || !drugId || !dosage.trim() || Number(quantity) < 1
                }
                onClick={async () => {
                  setSavingRx(true);
                  try {
                    await saveStationConsultationPrescription({
                      data: {
                        clinicId,
                        departmentId,
                        appointmentId: workspace.appointment.appointmentId,
                        notes: rxNotes,
                        items: [
                          {
                            drugId,
                            dosageInstructions: dosage.trim(),
                            quantityPrescribed: Number(quantity),
                          },
                        ],
                      },
                    });
                    toast.success(t("station.consult.prescriptionSaved"));
                    setDosage("");
                    setRxNotes("");
                    setQuantity("1");
                    await router.invalidate();
                  } catch {
                    toast.error(t("station.consult.prescriptionSaveFailed"));
                  } finally {
                    setSavingRx(false);
                  }
                }}
              >
                {savingRx
                  ? t("station.consult.savingPrescription")
                  : t("station.consult.savePrescription")}
              </Button>
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

function EventFormDataSummary({ formData }: { formData: unknown }) {
  const items = Array.isArray(formData)
    ? (formData as EventFormDataItem[])
    : safeJSONParse<EventFormDataItem[]>(formData, []);
  const rows = items
    .map((item) => ({
      name: item.name,
      value: formatFormDataValue(item),
    }))
    .filter((row) => row.value.length > 0);

  if (rows.length === 0) {
    return <p className="text-sm">{summarizeFormData(formData)}</p>;
  }

  return (
    <ul className="grid gap-1 text-sm">
      {rows.map((row) => (
        <li key={`${row.name}:${row.value}`}>
          <span className="text-muted-foreground">{row.name}: </span>
          {row.value}
        </li>
      ))}
    </ul>
  );
}

function Vital({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-xs text-muted-foreground">{label}</div>
      <div className="font-medium">{value}</div>
    </div>
  );
}
