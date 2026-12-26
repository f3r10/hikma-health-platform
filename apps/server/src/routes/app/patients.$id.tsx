import { PatientProblemsList } from "@/components/patient/PatientProblemsList";
import {
  PediatricGrowthBadge,
  PediatricGrowthPanel,
} from "@/components/growth/pediatric-growth-panel";
import { assessPediatricGrowth } from "@hikmahealth/common";
import {
  AdultBmiBadge,
  PatientVitalsCard,
} from "@/components/patient/PatientVitalsCard";
import { PrescriptionsList } from "@/components/patient/PrescriptionsList";
import { RecentVisitsList } from "@/components/patient/RecentVisitsList";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { Result } from "@/lib/result";
import { getAppointmentsByPatientId } from "@/lib/server-functions/appointments";
import type { Pagination } from "@/lib/server-functions/builders";
import { getPatientProblems } from "@/lib/server-functions/patient-problems";
import {
  getPatientById,
  softDeletePatientsByIds,
} from "@/lib/server-functions/patients";
import { getPatientPrescriptions } from "@/lib/server-functions/prescriptions";
import {
  type VisitWithEvents,
  getPatientVisits,
} from "@/lib/server-functions/visits";
import { getPatientVitals } from "@/lib/server-functions/vitals";
import { parseCivilDate } from "@/lib/utils";
import type Appointment from "@/models/appointment";
import type Clinic from "@/models/clinic";
import type Patient from "@/models/patient";
import type PatientProblem from "@/models/patient-problem";
import type PatientVital from "@/models/patient-vital";
import type Prescription from "@/models/prescription";
import type User from "@/models/user";
import { Logger } from "@hikmahealth/js-utils";
import { EcuadorIdentityCard } from "@/components/patient/EcuadorIdentityCard";
import { getPatientRegistrationForm } from "@/lib/server-functions/patient-registration-forms";
import type PatientRegistrationForm from "@/models/patient-registration-form";
import {
  createFileRoute,
  getRouteApi,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { Calendar, LucideUser, MapPin, Phone } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";
import { isAdminWebRole } from "@/lib/auth/web-access";

const appRoute = getRouteApi("/app");

export const Route = createFileRoute("/app/patients/$id")({
  beforeLoad: requireClinicalRoute,
  component: RouteComponent,
  loader: async ({ params }) => {
    const patientId = params["id"];

    const emptyPagination: Pagination = {
      offset: 0,
      limit: 10,
      total: 0,
      hasMore: false,
    };

    const result: {
      patient: Patient.EncodedT | null;
      vitals: PatientVital.EncodedT[];
      appointments: {
        appointment: Appointment.EncodedT;
        patient: Patient.EncodedT;
        clinic: Clinic.EncodedT;
        provider: User.EncodedT;
      }[];
      visits: VisitWithEvents[];
      visitsPagination: Pagination;
      prescriptions: Prescription.EncodedT[];
      prescriptionsPagination: Pagination;
      prescriptionStatusCounts: Prescription.StatusCount[];
      problems: PatientProblem.EncodedT[];
      problemsPagination: Pagination;
      registrationFields: PatientRegistrationForm.Field[];
    } = {
      patient: null,
      vitals: [],
      appointments: [],
      visits: [],
      visitsPagination: emptyPagination,
      prescriptions: [],
      prescriptionsPagination: emptyPagination,
      prescriptionStatusCounts: [],
      problems: [],
      problemsPagination: emptyPagination,
      registrationFields: [],
    };
    if (!patientId || patientId === "new") {
      return result;
    }

    try {
      const { patient } = await getPatientById({ data: { id: patientId } });

      if (!patient) {
        return result;
      }

      result.patient = patient;

      const [
        appointmentsRes,
        visitsRes,
        prescriptionsRes,
        problemsRes,
        vitals,
      ] = await Promise.all([
        getAppointmentsByPatientId({ data: { patientId } }).catch((e) => {
          Logger.error({ msg: "Failed to fetch appointments:", e });
          return { data: [], error: e };
        }),
        getPatientVisits({
          data: { patientId, limit: 10, offset: 0, includeEvents: true },
        }).catch((e) => {
          Logger.error({ msg: "Failed to fetch visits:", e });
          return {
            ok: false as const,
            error: {
              _tag: "ServerError" as const,
              message: String(e),
            },
          };
        }),
        getPatientPrescriptions({
          data: { patientId, limit: 10, offset: 0 },
        }).catch((e) => {
          Logger.error({ msg: "Failed to fetch prescriptions:", e });
          return {
            ok: false as const,
            error: {
              _tag: "ServerError" as const,
              message: String(e),
            },
          };
        }),
        getPatientProblems({
          data: { patientId, limit: 5, offset: 0 },
        }).catch((e) => {
          Logger.error({ msg: "Failed to fetch problems:", e });
          return {
            ok: false as const,
            error: {
              _tag: "ServerError" as const,
              message: String(e),
            },
          };
        }),
        getPatientVitals({ data: { patientId } }).catch((e) => {
          Logger.error({ msg: "Failed to fetch vitals:", e });
          return [] as PatientVital.EncodedT[];
        }),
      ]);

      result.appointments = appointmentsRes.data || [];

      const visitsData = Result.getOrElse(visitsRes, {
        items: [] as VisitWithEvents[],
        pagination: emptyPagination,
      });
      result.visits = visitsData.items;
      result.visitsPagination = visitsData.pagination;

      const rxData = Result.getOrElse(prescriptionsRes, {
        items: [] as Prescription.EncodedT[],
        statusCounts: [] as Prescription.StatusCount[],
        pagination: emptyPagination,
      });
      result.prescriptions = rxData.items;
      result.prescriptionsPagination = rxData.pagination;
      result.prescriptionStatusCounts = rxData.statusCounts;

      const problemsData = Result.getOrElse(problemsRes, {
        items: [] as PatientProblem.EncodedT[],
        pagination: emptyPagination,
      });
      result.problems = problemsData.items;
      result.problemsPagination = problemsData.pagination;

      result.vitals = vitals || [];
      result.registrationFields =
        (await getPatientRegistrationForm().catch(() => undefined))?.fields ??
        [];

      return result;
    } catch (error) {
      Logger.error({ msg: "Failed to fetch patient:", error });
      return result;
    }
  },
});

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const {
    patient,
    vitals: initialVitals,
    appointments,
    visits: initialVisits,
    visitsPagination: initialVisitsPag,
    prescriptions: initialPrescriptions,
    prescriptionsPagination: initialRxPag,
    prescriptionStatusCounts: initialRxStatusCounts,
    problems: initialProblems,
    problemsPagination: initialProblemsPag,
    registrationFields,
  } = Route.useLoaderData();
  const params = Route.useParams();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const patientId = params.id;
  const isEditing = !!patientId && patientId !== "new";
  const { currentUser } = appRoute.useLoaderData();
  const canAdminPatients = isAdminWebRole(currentUser?.role);
  // Optional-chained: the `!patient` guard is further down, after the hooks, so
  // this runs even when the patient failed to load.
  const patientDateOfBirth = parseCivilDate(patient?.date_of_birth);
  const [mostRecentVital, setMostRecentVital] = useState<
    typeof PatientVital.PatientVitalSchema.Encoded | null
  >(null);

  const [visits, setVisits] = useState(initialVisits);
  const [visitsPag, setVisitsPag] = useState(initialVisitsPag);
  const [visitsLoading, setVisitsLoading] = useState(false);

  const [prescriptions, setPrescriptions] = useState(initialPrescriptions);
  const [rxPag, setRxPag] = useState(initialRxPag);
  const [rxStatusCounts, setRxStatusCounts] = useState(initialRxStatusCounts);
  const [rxLoading, setRxLoading] = useState(false);

  const [problems, setProblems] = useState(initialProblems);
  const [problemsPag, setProblemsPag] = useState(initialProblemsPag);
  const [problemsLoading, setProblemsLoading] = useState(false);

  useEffect(() => {
    setVisits(initialVisits);
    setVisitsPag(initialVisitsPag);
  }, [initialVisits, initialVisitsPag]);

  useEffect(() => {
    setPrescriptions(initialPrescriptions);
    setRxPag(initialRxPag);
    setRxStatusCounts(initialRxStatusCounts);
  }, [initialPrescriptions, initialRxPag, initialRxStatusCounts]);

  useEffect(() => {
    setProblems(initialProblems);
    setProblemsPag(initialProblemsPag);
  }, [initialProblems, initialProblemsPag]);

  useEffect(() => {
    if (initialVitals && initialVitals.length > 0) {
      setMostRecentVital(initialVitals[0]);
    }
  }, [initialVitals]);

  const handleVisitsPageChange = useCallback(
    async (offset: number) => {
      if (!patientId) return;
      setVisitsLoading(true);
      try {
        const res = await getPatientVisits({
          data: { patientId, offset, limit: 10, includeEvents: true },
        });
        if (res.ok) {
          setVisits(res.data.items);
          setVisitsPag(res.data.pagination);
        }
      } catch (e) {
        Logger.error({ msg: "Failed to fetch visits page:", e });
      } finally {
        setVisitsLoading(false);
      }
    },
    [patientId],
  );

  const handleRxPageChange = useCallback(
    async (offset: number) => {
      if (!patientId) return;
      setRxLoading(true);
      try {
        const res = await getPatientPrescriptions({
          data: { patientId, offset, limit: 10 },
        });
        if (res.ok) {
          setPrescriptions(res.data.items);
          setRxPag(res.data.pagination);
          setRxStatusCounts(res.data.statusCounts ?? []);
        }
      } catch (e) {
        Logger.error({ msg: "Failed to fetch prescriptions page:", e });
      } finally {
        setRxLoading(false);
      }
    },
    [patientId],
  );

  const handleProblemsPageChange = useCallback(
    async (offset: number) => {
      if (!patientId) return;
      setProblemsLoading(true);
      try {
        const res = await getPatientProblems({
          data: { patientId, offset, limit: 5 },
        });
        if (res.ok) {
          setProblems(res.data.items);
          setProblemsPag(res.data.pagination);
        }
      } catch (e) {
        Logger.error({ msg: "Failed to fetch problems page:", e });
      } finally {
        setProblemsLoading(false);
      }
    },
    [patientId],
  );

  const appointmentStatusLabel = (status: string | null | undefined) => {
    switch (status) {
      case "pending":
        return t("appointments.status.pending");
      case "confirmed":
        return t("appointments.status.confirmed");
      case "cancelled":
        return t("appointments.status.cancelled");
      case "completed":
        return t("appointments.status.completed");
      case "checked_in":
        return t("appointments.status.checkedIn");
      default:
        return status || t("appointments.status.pending");
    }
  };

  if (!isEditing || !patient) {
    toast.error(t("patients.detail.notFound"));
    throw redirect({
      to: "/app/patients",
      from: "/app/patients/$",
      state: {},
      replace: true,
    });
  }

  // The DOB is a civil date, so it is parsed from local parts to match the
  // local getters below — see `parseCivilDate`.
  const calculateAge = (dob: Date | string | undefined) => {
    const birthDate = parseCivilDate(dob);
    if (!birthDate) return t("patients.detail.unknown");
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();
    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < birthDate.getDate())
    ) {
      age--;
    }
    return age;
  };

  const getInitials = (givenName?: string, surname?: string) => {
    const first = givenName?.[0] || "";
    const last = surname?.[0] || "";
    return (first + last).toUpperCase() || t("patients.detail.initials");
  };

  const handleEditAppointment = (appointmentId: Appointment.EncodedT["id"]) => {
    navigate({
      to: `/app/appointments/edit/${appointmentId}`,
    });
  };

  const handleDeletePatient = async (patientId: string) => {
    if (confirm(t("patients.detail.deleteConfirm"))) {
      const { error, success } = await softDeletePatientsByIds({
        data: { ids: [patientId] },
      });

      if (!error && success) {
        toast.success(t("patients.detail.deleted"));
        window.history.back();
        router.invalidate({ sync: true });
      } else {
        toast.error(t("patients.detail.deleteFailed"));
      }
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      <Card>
        <CardHeader>
          <div className="flex items-start justify-between">
            <div className="flex items-center space-x-4">
              <Avatar className="h-20 w-20">
                <AvatarImage src={patient.photo_url || undefined} />
                <AvatarFallback className="text-lg">
                  {getInitials(patient.given_name, patient.surname)}
                </AvatarFallback>
              </Avatar>
              <div>
                <CardTitle className="text-2xl">
                  {patient.given_name || "—"} {patient.surname || "—"}
                </CardTitle>
                <CardDescription className="mt-1">
                  {t("patients.detail.patientId", {
                    id: patient.external_patient_id || patient.id,
                  })}
                </CardDescription>
                <div className="flex items-center gap-4 mt-2">
                  <Badge variant="outline" className="font-normal">
                    <LucideUser className="mr-1 h-3 w-3" />
                    {patient.sex === "male"
                      ? t("patients.ecuador.intake.sexMale")
                      : patient.sex === "female"
                        ? t("patients.ecuador.intake.sexFemale")
                        : patient.sex || t("patients.detail.unknown")}
                  </Badge>
                  <Badge variant="outline" className="font-normal">
                    <Calendar className="mr-1 h-3 w-3" />
                    {t("patients.detail.age", {
                      age: patient.date_of_birth
                        ? calculateAge(patient.date_of_birth)
                        : t("patients.detail.unknown"),
                    })}
                  </Badge>
                </div>
              </div>
            </div>
          </div>
        </CardHeader>
      </Card>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {t("patients.detail.demographics")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("patients.detail.dateOfBirth")}
              </span>
              <span className="font-medium">
                {patientDateOfBirth
                  ? formatDate(patientDateOfBirth, "MMM dd, yyyy")
                  : "—"}
              </span>
            </div>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("patients.detail.sex")}
              </span>
              <span className="font-medium">
                {patient.sex === "male"
                  ? t("patients.ecuador.intake.sexMale")
                  : patient.sex === "female"
                    ? t("patients.ecuador.intake.sexFemale")
                    : patient.sex || "—"}
              </span>
            </div>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("patients.detail.citizenship")}
              </span>
              <span className="font-medium">{patient.citizenship || "—"}</span>
            </div>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("patients.detail.governmentId")}
              </span>
              <span className="font-medium">
                {patient.government_id || "—"}
              </span>
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-lg">
              {t("patients.detail.contact")}
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center">
                <Phone className="mr-2 h-4 w-4" />
                {t("patients.detail.phone")}
              </span>
              <span className="font-medium">{patient.phone || "—"}</span>
            </div>
            <Separator />
            <div className="flex items-center justify-between">
              <span className="text-muted-foreground flex items-center">
                <MapPin className="mr-2 h-4 w-4" />
                {t("patients.detail.hometown")}
              </span>
              <span className="font-medium">{patient.hometown || "—"}</span>
            </div>
            <Separator />
            <div className="flex justify-between">
              <span className="text-muted-foreground">
                {t("patients.detail.camp")}
              </span>
              <span className="font-medium">{patient.camp || "—"}</span>
            </div>
          </CardContent>
        </Card>
      </div>

      <EcuadorIdentityCard
        patient={patient}
        fields={registrationFields ?? []}
        onSaved={() => router.invalidate()}
      />

      <PatientVitalsCard
        vital={mostRecentVital}
        dateOfBirth={patient.date_of_birth ?? null}
        sex={patient.sex ?? null}
        history={initialVitals ?? []}
      />

      <Tabs defaultValue="visits" className="w-full">
        <TabsList className="grid w-full grid-cols-5">
          <TabsTrigger value="visits">
            {t("patients.detail.tabs.visits")}
          </TabsTrigger>
          <TabsTrigger value="problems">
            {t("patients.detail.tabs.problems")}
          </TabsTrigger>
          <TabsTrigger value="vitals">
            {t("patients.detail.tabs.vitals")}
          </TabsTrigger>
          <TabsTrigger value="prescriptions">
            {t("patients.detail.tabs.prescriptions")}
          </TabsTrigger>
          <TabsTrigger value="appointments">
            {t("patients.detail.tabs.appointments")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="visits">
          <RecentVisitsList
            visits={visits}
            pagination={visitsPag}
            onPageChange={handleVisitsPageChange}
            loading={visitsLoading}
          />
        </TabsContent>

        <TabsContent value="problems">
          <PatientProblemsList
            problems={problems}
            pagination={problemsPag}
            onPageChange={handleProblemsPageChange}
            loading={problemsLoading}
          />
        </TabsContent>

        <TabsContent value="vitals">
          <Card>
            <CardHeader>
              <CardTitle>{t("patients.detail.vitalsTitle")}</CardTitle>
              <CardDescription>
                {t("patients.detail.vitalsDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {initialVitals && initialVitals.length > 0 ? (
                <div className="space-y-4">
                  {mostRecentVital && (
                    <PediatricGrowthPanel
                      sex={patient.sex ?? null}
                      dateOfBirth={patient.date_of_birth ?? null}
                      heightCm={mostRecentVital.height_cm}
                      weightKg={mostRecentVital.weight_kg}
                      bmi={mostRecentVital.bmi}
                      asOf={mostRecentVital.timestamp}
                      history={initialVitals
                        .filter((entry) => entry.id !== mostRecentVital.id)
                        .map((entry) => ({
                          timestamp: entry.timestamp,
                          heightCm: entry.height_cm,
                          weightKg: entry.weight_kg,
                          bmi: entry.bmi,
                        }))}
                    />
                  )}
                  {initialVitals.slice(0, 5).map((vital) => {
                    const bmiNumber = Number(vital.bmi);
                    const bmiText =
                      Number.isFinite(bmiNumber) && bmiNumber > 0
                        ? bmiNumber.toFixed(1)
                        : null;
                    return (
                      <div key={vital.id} className="border rounded-lg p-4">
                        <div className="flex justify-between items-start">
                          <div className="space-y-1">
                            <p className="text-sm font-medium">
                              {formatDate(
                                new Date(vital.timestamp),
                                "MMM dd, yyyy HH:mm",
                              )}
                            </p>
                            <div className="flex gap-4 text-sm text-muted-foreground flex-wrap">
                              {vital.systolic_bp && vital.diastolic_bp && (
                                <span>
                                  {t("patients.detail.bp", {
                                    systolic: vital.systolic_bp,
                                    diastolic: vital.diastolic_bp,
                                  })}
                                </span>
                              )}
                              {vital.heart_rate && (
                                <span>
                                  {t("patients.detail.hr", {
                                    value: vital.heart_rate,
                                  })}
                                </span>
                              )}
                              {vital.pulse_rate && (
                                <span>
                                  {t("patients.detail.pr", {
                                    value: vital.pulse_rate,
                                  })}
                                </span>
                              )}
                              {vital.temperature_celsius && (
                                <span>
                                  {t("patients.detail.temp", {
                                    value: vital.temperature_celsius,
                                  })}
                                </span>
                              )}
                              {vital.oxygen_saturation && (
                                <span>
                                  {t("patients.detail.oxygen", {
                                    value: vital.oxygen_saturation,
                                  })}
                                </span>
                              )}
                              {vital.pain_level && (
                                <span>
                                  {t("patients.detail.pain", {
                                    value: vital.pain_level,
                                  })}
                                </span>
                              )}
                              {bmiText && (
                                <span className="inline-flex items-center gap-2">
                                  {t("patients.detail.bmi", { value: bmiText })}
                                  <AdultBmiBadge
                                    bmi={vital.bmi}
                                    heightCm={vital.height_cm}
                                    weightKg={vital.weight_kg}
                                    dateOfBirth={patient.date_of_birth ?? null}
                                    asOf={vital.timestamp}
                                  />
                                </span>
                              )}
                              <PediatricHistoryBadges
                                sex={patient.sex ?? null}
                                dateOfBirth={patient.date_of_birth ?? null}
                                vital={vital}
                              />
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              ) : (
                <div className="text-center py-8 text-muted-foreground">
                  {t("patients.detail.vitalsEmpty")}
                </div>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prescriptions">
          <PrescriptionsList
            prescriptions={prescriptions}
            pagination={rxPag}
            statusCounts={rxStatusCounts}
            onPageChange={handleRxPageChange}
            loading={rxLoading}
          />
        </TabsContent>

        <TabsContent value="appointments">
          <Card>
            <CardHeader>
              <CardTitle>{t("patients.detail.tabs.appointments")}</CardTitle>
              <CardDescription>
                {t("patients.detail.appointmentsDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {appointments.length === 0 && (
                <div className="text-center py-8 text-muted-foreground">
                  {t("patients.detail.appointmentsEmpty")}
                </div>
              )}
              {appointments.map(({ appointment, provider, clinic }) => (
                <div
                  key={appointment.id}
                  className="border rounded-lg p-4 mb-4 last:mb-0"
                >
                  <div className="flex justify-between items-start mb-3">
                    <div className="space-y-1">
                      <p className="font-medium">
                        {t("patients.detail.appointmentWhen", {
                          date: formatDate(
                            new Date(appointment.timestamp),
                            "MMM dd, yyyy",
                          ),
                          time: formatDate(
                            new Date(appointment.timestamp),
                            "HH:mm",
                          ),
                        })}
                      </p>
                      <div className="flex gap-2">
                        <Badge
                          variant={
                            appointment.status === "completed"
                              ? "default"
                              : appointment.status === "confirmed"
                                ? "secondary"
                                : appointment.status === "cancelled"
                                  ? "destructive"
                                  : appointment.status === "checked_in"
                                    ? "outline"
                                    : "secondary"
                          }
                        >
                          {appointmentStatusLabel(appointment.status)}
                        </Badge>
                        {appointment.duration && (
                          <Badge variant="outline">
                            {t("patients.detail.durationMinutes", {
                              count: appointment.duration,
                            })}
                          </Badge>
                        )}
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleEditAppointment(appointment.id)}
                        >
                          {t("common.buttons.edit")}
                        </Button>
                      </div>
                    </div>
                    <div className="text-right text-sm">
                      <p className="text-muted-foreground">
                        {t("patients.detail.appointmentId")}
                      </p>
                      <p className="font-mono text-xs">
                        {appointment.id.slice(0, 8)}
                      </p>
                    </div>
                  </div>

                  {appointment.notes && (
                    <div className="mb-3">
                      <p className="text-sm text-muted-foreground mb-1">
                        {t("patients.detail.notes")}
                      </p>
                      <p className="text-sm">{appointment.notes}</p>
                    </div>
                  )}

                  <div className="grid grid-cols-2 gap-2 text-sm">
                    {appointment.clinic_id && (
                      <div>
                        <span className="text-muted-foreground">
                          {t("patients.detail.clinic")}
                        </span>
                        <span className="font-medium">
                          {clinic.name || t("patients.detail.unknown")}
                        </span>
                      </div>
                    )}
                    {appointment.provider_id && (
                      <div>
                        <span className="text-muted-foreground">
                          {t("patients.detail.provider")}
                        </span>
                        <span className="font-medium">
                          {provider.name || t("patients.detail.unknown")}
                        </span>
                      </div>
                    )}
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      {/* Danger Section */}
      {canAdminPatients && (
      <Card>
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-lg text-red-700">
              {t("patients.detail.danger")}
            </CardTitle>
          </div>
        </CardHeader>
        <CardContent>
          <h3 className="text-md font-semibold">
            {t("patients.detail.deletePatient")}
          </h3>
          <Button
            variant="outline"
            onClick={() => handleDeletePatient(patient.id)}
            className=""
          >
            {t("patients.detail.deleteSure")}
          </Button>
        </CardContent>
      </Card>
      )}
    </div>
  );
}

function PediatricHistoryBadges({
  sex,
  dateOfBirth,
  vital,
}: {
  sex: string | null;
  dateOfBirth: Date | string | null;
  vital: {
    timestamp: Date | string;
    height_cm?: unknown;
    weight_kg?: unknown;
    bmi?: unknown;
  };
}) {
  const assessment = assessPediatricGrowth({
    sex,
    dateOfBirth,
    heightCm: vital.height_cm as number | string | null,
    weightKg: vital.weight_kg as number | string | null,
    bmi: vital.bmi as number | string | null,
    asOf: vital.timestamp,
  });
  if (!assessment) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      {assessment.indicators.map((result) => (
        <PediatricGrowthBadge key={result.indicator} result={result} />
      ))}
    </span>
  );
}
