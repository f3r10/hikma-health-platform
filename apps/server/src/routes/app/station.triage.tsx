import { PatientSearchSelect } from "@/components/patient-search-select";
import { BrigadeSelect } from "@/components/station/brigade-select";
import { StationBmiReadout } from "@/components/station/station-bmi-readout";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { getCurrentUser } from "@/lib/server-functions/auth";
import {
  getStationTriageContext,
  getStationTriageSpecialtyLoads,
  registerStationPatient,
  saveStationVitals,
  sendStationPatientToSpecialties,
} from "@/lib/server-functions/station";
import {
  buildTriageCrowdingWarning,
  type TriageSpecialtyLoad,
} from "@/lib/station-crowding";
import type { StationVitalsInput } from "@/lib/station-flow";
import { stationVitalsHaveAnyValue } from "@/lib/station-triage-rules";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";

export const Route = createFileRoute("/app/station/triage")({
  beforeLoad: requireClinicalRoute,
  validateSearch: (search: Record<string, unknown>) => ({
    clinicId:
      typeof search.clinicId === "string" && search.clinicId.length > 0
        ? search.clinicId
        : undefined,
    patientId:
      typeof search.patientId === "string" && search.patientId.length > 0
        ? search.patientId
        : undefined,
  }),
  loaderDeps: ({ search: { clinicId, patientId } }) => ({ clinicId, patientId }),
  loader: async ({ deps }) => {
    const user = await getCurrentUser();
    const userClinicId =
      user && typeof user.clinic_id === "string" ? user.clinic_id : null;
    return getStationTriageContext({
      data: {
        clinicId: deps.clinicId ?? null,
        userClinicId,
        patientId: deps.patientId ?? null,
      },
    });
  },
  component: StationTriagePage,
});

const emptyVitals: StationVitalsInput = {
  systolic_bp: null,
  diastolic_bp: null,
  heart_rate: null,
  temperature_celsius: null,
  oxygen_saturation: null,
  respiratory_rate: null,
  weight_kg: null,
  height_cm: null,
  pain_level: null,
};

function numberOrNull(value: string): number | null {
  if (!value.trim()) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function StationTriagePage() {
  const { t } = useAppTranslation();
  const {
    clinics,
    clinicId,
    specialties,
    specialtyLoads,
    visitId,
    latestVitals,
    patient,
    ecuadorProfile,
  } = Route.useLoaderData();
  const navigate = Route.useNavigate();

  const [givenName, setGivenName] = useState("");
  const [surname, setSurname] = useState("");
  const [dateOfBirth, setDateOfBirth] = useState("");
  const [sex, setSex] = useState("");
  const [phone, setPhone] = useState("");
  const [registering, setRegistering] = useState(false);
  const [savingVitals, setSavingVitals] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedSpecialties, setSelectedSpecialties] = useState<string[]>([]);
  const [vitals, setVitals] = useState<StationVitalsInput>(emptyVitals);
  const [vitalsDirty, setVitalsDirty] = useState(false);
  const [vitalsRecordedToday, setVitalsRecordedToday] = useState(
    Boolean(latestVitals),
  );
  const [vitalsError, setVitalsError] = useState<string | null>(null);
  const [sendError, setSendError] = useState<string | null>(null);
  const [liveSpecialtyLoads, setLiveSpecialtyLoads] =
    useState<TriageSpecialtyLoad[]>(specialtyLoads);

  useEffect(() => {
    setLiveSpecialtyLoads(specialtyLoads);
  }, [specialtyLoads]);

  useEffect(() => {
    setVitals(emptyVitals);
    setVitalsDirty(false);
    setVitalsRecordedToday(Boolean(latestVitals));
    setVitalsError(null);
    setSendError(null);
    setSelectedSpecialties([]);
  }, [patient?.id, latestVitals?.id]);

  const clinicSearch = clinicId ? { clinicId } : {};

  const patientName = useMemo(() => {
    if (!patient) return "";
    return `${patient.given_name ?? ""} ${patient.surname ?? ""}`.trim();
  }, [patient]);

  const setVital = (key: keyof StationVitalsInput, value: string) => {
    setVitals((current) => ({ ...current, [key]: numberOrNull(value) }));
    setVitalsDirty(true);
    setVitalsError(null);
  };

  const toggleSpecialty = (departmentId: string, checked: boolean) => {
    const load = liveSpecialtyLoads.find((row) => row.id === departmentId);
    if (load?.unstaffed) return;
    setSelectedSpecialties((current) =>
      checked
        ? [...new Set([...current, departmentId])]
        : current.filter((id) => id !== departmentId),
    );
    setSendError(null);
  };

  const loadsById = useMemo(() => {
    return new Map(liveSpecialtyLoads.map((load) => [load.id, load]));
  }, [liveSpecialtyLoads]);

  const crowdingWarning = useMemo(
    () => buildTriageCrowdingWarning(liveSpecialtyLoads, selectedSpecialties),
    [liveSpecialtyLoads, selectedSpecialties],
  );

  const refreshSpecialtyLoads = async () => {
    if (!clinicId) return;
    const refreshed = await getStationTriageSpecialtyLoads({
      data: { clinicId, userClinicId: null },
    });
    setLiveSpecialtyLoads(refreshed.specialtyLoads);
  };

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-2">
        <Link
          to="/app/station"
          search={clinicSearch}
          className="text-sm text-muted-foreground underline"
        >
          {t("station.triage.backToHub")}
        </Link>
        <h1 className="text-2xl font-semibold">{t("station.triage.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("station.triage.description")}
        </p>
      </div>

      <BrigadeSelect
        clinics={clinics}
        clinicId={clinicId}
        onChange={(nextClinicId) =>
          navigate({ search: { clinicId: nextClinicId } })
        }
      />

      {!patient ? (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("station.triage.searchTitle")}</CardTitle>
              <CardDescription>
                {t("station.triage.searchDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              <PatientSearchSelect
                label={t("station.triage.searchLabel")}
                onChange={(selected) => {
                  if (!selected || !clinicId) return;
                  navigate({
                    search: { clinicId, patientId: selected.id },
                  });
                }}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>
                {ecuadorProfile
                  ? t("station.triage.registerNewPatient")
                  : t("station.triage.registerTitle")}
              </CardTitle>
              {ecuadorProfile ? (
                <CardDescription>
                  {t("station.triage.registerNewPatientDescription")}
                </CardDescription>
              ) : null}
            </CardHeader>
            <CardContent className="grid gap-3">
              {ecuadorProfile ? (
                <Button asChild disabled={!clinicId}>
                  <Link
                    to="/app/patients/register"
                    search={{
                      from: "triage",
                      clinicId: clinicId ?? undefined,
                    }}
                    data-testid="triage-register-new-patient"
                  >
                    {t("station.triage.registerNewPatient")}
                  </Link>
                </Button>
              ) : (
                <>
              <div className="grid gap-2">
                <Label>{t("station.triage.givenName")}</Label>
                <Input
                  value={givenName}
                  onChange={(event) => setGivenName(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label>{t("station.triage.surname")}</Label>
                <Input
                  value={surname}
                  onChange={(event) => setSurname(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label>{t("station.triage.dateOfBirth")}</Label>
                <Input
                  type="date"
                  value={dateOfBirth}
                  onChange={(event) => setDateOfBirth(event.target.value)}
                />
              </div>
              <div className="grid gap-2">
                <Label>{t("station.triage.sex")}</Label>
                <Select value={sex} onValueChange={setSex}>
                  <SelectTrigger>
                    <SelectValue
                      placeholder={t("station.triage.sexPlaceholder")}
                    />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="female">
                      {t("station.triage.sexFemale")}
                    </SelectItem>
                    <SelectItem value="male">
                      {t("station.triage.sexMale")}
                    </SelectItem>
                    <SelectItem value="other">
                      {t("station.triage.sexOther")}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="grid gap-2">
                <Label>{t("station.triage.phone")}</Label>
                <Input
                  value={phone}
                  onChange={(event) => setPhone(event.target.value)}
                />
              </div>
              <Button
                disabled={!clinicId || registering}
                onClick={async () => {
                  if (!clinicId) return;
                  setRegistering(true);
                  try {
                    const result = await registerStationPatient({
                      data: {
                        clinicId,
                        givenName,
                        surname,
                        dateOfBirth: dateOfBirth || null,
                        sex: sex || null,
                        phone: phone || null,
                      },
                    });
                    toast.success(t("station.triage.registered"));
                    navigate({
                      search: { clinicId, patientId: result.patientId },
                    });
                  } catch {
                    toast.error(t("station.triage.registerFailed"));
                  } finally {
                    setRegistering(false);
                  }
                }}
              >
                {registering
                  ? t("station.triage.registering")
                  : t("station.triage.register")}
              </Button>
                </>
              )}
            </CardContent>
          </Card>
        </div>
      ) : (
        <div className="grid gap-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle>{t("station.triage.selectedPatient")}</CardTitle>
                <CardDescription>{patientName}</CardDescription>
              </div>
              <Button
                variant="outline"
                onClick={() =>
                  navigate({
                    search: { clinicId: clinicId ?? undefined },
                  })
                }
              >
                {t("station.triage.changePatient")}
              </Button>
            </CardHeader>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("station.triage.vitalsTitle")}</CardTitle>
              <CardDescription>
                {t("station.triage.vitalsDescription")}
              </CardDescription>
              {vitalsRecordedToday ? (
                <p
                  className="text-sm text-muted-foreground"
                  data-testid="triage-vitals-on-file"
                >
                  {t("station.triage.vitalsOnFile")}
                </p>
              ) : null}
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-3">
              {(
                [
                  ["systolic_bp", "station.triage.systolic"],
                  ["diastolic_bp", "station.triage.diastolic"],
                  ["heart_rate", "station.triage.heartRate"],
                  ["temperature_celsius", "station.triage.temperature"],
                  ["oxygen_saturation", "station.triage.oxygen"],
                  ["respiratory_rate", "station.triage.respiratoryRate"],
                  ["weight_kg", "station.triage.weight"],
                  ["height_cm", "station.triage.height"],
                  ["pain_level", "station.triage.pain"],
                ] as const
              ).map(([key, labelKey]) => (
                <div key={key} className="grid gap-2">
                  <Label>{t(labelKey)}</Label>
                  <Input
                    type="number"
                    onChange={(event) => setVital(key, event.target.value)}
                  />
                </div>
              ))}
              <div className="md:col-span-3">
                <StationBmiReadout
                  heightCm={vitals.height_cm}
                  weightKg={vitals.weight_kg}
                  dateOfBirth={patient.dateOfBirth}
                />
              </div>
              <div className="md:col-span-3">
                <Button
                  disabled={savingVitals || !clinicId}
                  onClick={async () => {
                    if (!clinicId) return;
                    setSavingVitals(true);
                    try {
                      await saveStationVitals({
                        data: {
                          clinicId,
                          patientId: patient.id,
                          visitId,
                          vitals,
                        },
                      });
                      setVitalsRecordedToday(true);
                      setVitalsDirty(false);
                      setVitalsError(null);
                      toast.success(t("station.triage.vitalsSaved"));
                    } catch {
                      toast.error(t("station.triage.vitalsFailed"));
                    } finally {
                      setSavingVitals(false);
                    }
                  }}
                >
                  {savingVitals
                    ? t("station.triage.savingVitals")
                    : t("station.triage.saveVitals")}
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>{t("station.triage.specialtiesTitle")}</CardTitle>
              <CardDescription>
                {t("station.triage.specialtiesDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {specialties.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("station.triage.noSpecialties")}
                </p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {specialties.map((department) => {
                    const load = loadsById.get(department.id);
                    const waitingCount = load?.waitingCount ?? 0;
                    const unstaffed = load?.unstaffed === true;
                    const selected =
                      !unstaffed &&
                      selectedSpecialties.includes(department.id);
                    return (
                      <label
                        key={department.id}
                        data-testid={`triage-specialty-${department.id}`}
                        className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm ${
                          unstaffed
                            ? "cursor-not-allowed border-border bg-muted text-muted-foreground opacity-70"
                            : "cursor-pointer"
                        } ${
                          selected
                            ? "border-primary bg-primary/10"
                            : unstaffed
                              ? ""
                              : "border-border bg-background"
                        } ${load?.crowded && !unstaffed ? "border-amber-400" : ""}`}
                      >
                        <Checkbox
                          checked={selected}
                          disabled={unstaffed}
                          onCheckedChange={(checked) =>
                            toggleSpecialty(department.id, checked === true)
                          }
                        />
                        <span>
                          {t("station.triage.specialtyChip", {
                            name: department.name,
                            count: waitingCount,
                          })}
                          {unstaffed ? (
                            <span
                              className="ml-2 text-xs"
                              data-testid="triage-unstaffed-note"
                            >
                              {t("station.triage.noAssignedStaff")}
                            </span>
                          ) : null}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
              {crowdingWarning.kind !== "none" ? (
                <Alert
                  className="border-amber-400 bg-amber-50 text-amber-950"
                  data-testid="triage-crowding-warning"
                >
                  <AlertTitle>{t("station.triage.crowdingTitle")}</AlertTitle>
                  <AlertDescription className="text-amber-950">
                    {crowdingWarning.crowded.map((specialty) => (
                      <p key={specialty.id}>
                        {t("station.triage.crowdingLoad", {
                          name: specialty.name,
                          count: specialty.waitingCount,
                        })}
                      </p>
                    ))}
                    {crowdingWarning.kind === "suggest-medical" &&
                    crowdingWarning.medicalCareName ? (
                      <p>
                        {t("station.triage.crowdingSuggestMedical", {
                          medicalCare: crowdingWarning.medicalCareName,
                        })}
                      </p>
                    ) : null}
                    <p>{t("station.triage.crowdingCanContinue")}</p>
                  </AlertDescription>
                </Alert>
              ) : null}
              {vitalsError ? (
                <p
                  className="text-sm text-destructive"
                  data-testid="triage-vitals-required"
                >
                  {vitalsError}
                </p>
              ) : null}
              {sendError ? (
                <p
                  className="text-sm text-destructive"
                  data-testid="triage-send-error"
                >
                  {sendError}
                </p>
              ) : null}
              <Button
                disabled={sending || specialties.length === 0 || !clinicId}
                onClick={async () => {
                  if (!clinicId) {
                    toast.error(t("station.triage.selectPatient"));
                    return;
                  }
                  if (selectedSpecialties.length === 0) {
                    toast.error(t("station.triage.selectSpecialty"));
                    return;
                  }
                  const enteredVitals = stationVitalsHaveAnyValue(vitals);
                  if (!enteredVitals && !vitalsRecordedToday) {
                    const message = t("station.triage.vitalsRequired");
                    setVitalsError(message);
                    toast.error(message);
                    return;
                  }
                  setSending(true);
                  setSendError(null);
                  try {
                    await sendStationPatientToSpecialties({
                      data: {
                        clinicId,
                        patientId: patient.id,
                        departmentIds: selectedSpecialties,
                        visitId,
                        vitals:
                          enteredVitals && (vitalsDirty || !vitalsRecordedToday)
                            ? vitals
                            : null,
                      },
                    });
                    toast.success(t("station.triage.sent"));
                    try {
                      await refreshSpecialtyLoads();
                    } catch {
                      // Next patient load still fetches live counts.
                    }
                    navigate({
                      to: "/app/station",
                      search: { clinicId },
                    });
                  } catch (error) {
                    const message =
                      error instanceof Error && error.message
                        ? error.message
                        : t("station.triage.sendFailed");
                    setSendError(message);
                    toast.error(message);
                  } finally {
                    setSending(false);
                  }
                }}
              >
                {sending ? t("station.triage.sending") : t("station.triage.send")}
              </Button>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}
