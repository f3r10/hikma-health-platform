import { BrigadeSelect } from "@/components/station/brigade-select";
import { StationHandoffDialog } from "@/components/station/station-handoff-dialog";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";
import { getCurrentUser } from "@/lib/server-functions/auth";
import {
  claimStationSpecialtyAppointment,
  completeStationSpecialty,
  getStationSpecialtyQueue,
  reassignStationSpecialtyAppointment,
  setStationSpecialtyOnDuty,
} from "@/lib/server-functions/station";
import type { RemainingVisitArea, StationQueueItem } from "@/lib/station-flow";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";

const UNASSIGNED_VALUE = "__unassigned__";

export const Route = createFileRoute("/app/station/specialty/$departmentId")({
  beforeLoad: requireClinicalRoute,
  validateSearch: (search: Record<string, unknown>) => ({
    clinicId:
      typeof search.clinicId === "string" && search.clinicId.length > 0
        ? search.clinicId
        : undefined,
  }),
  loaderDeps: ({ search: { clinicId } }) => ({ clinicId }),
  loader: async ({ deps, params }) => {
    const user = await getCurrentUser();
    const userClinicId =
      user && typeof user.clinic_id === "string" ? user.clinic_id : null;
    return getStationSpecialtyQueue({
      data: {
        clinicId: deps.clinicId ?? null,
        userClinicId,
        departmentId: params.departmentId,
      },
    });
  },
  component: StationSpecialtyPage,
});

function reassignOptions(
  item: StationQueueItem,
  candidates: Array<{ userId: string; name: string }>,
) {
  if (
    item.providerId &&
    !candidates.some((provider) => provider.userId === item.providerId)
  ) {
    return [
      {
        userId: item.providerId,
        name: item.providerName ?? item.providerId,
      },
      ...candidates,
    ];
  }
  return candidates;
}

function patientLabel(
  item: StationQueueItem,
  unknownLabel: string,
): string {
  const name = `${item.givenName ?? ""} ${item.surname ?? ""}`.trim();
  return name || unknownLabel;
}

function StationSpecialtyPage() {
  const { t, formatDate } = useAppTranslation();
  const {
    clinics,
    clinicId,
    department,
    waiting,
    attended,
    onDutyDoctors,
    reassignCandidates,
    currentUserOnDuty,
    currentUserAssigned,
    currentUserCanToggleDuty,
    specialtyHasAssignments,
    brigadeHasAssignments,
    currentUserId,
  } = Route.useLoaderData();
  const { departmentId } = Route.useParams();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const [completingId, setCompletingId] = useState<string | null>(null);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [reassigningId, setReassigningId] = useState<string | null>(null);
  const [togglingDuty, setTogglingDuty] = useState(false);
  const [handoffAreas, setHandoffAreas] = useState<RemainingVisitArea[] | null>(
    null,
  );
  const clinicSearch = clinicId ? { clinicId } : {};
  const myWaiting = waiting.filter(
    (item) => currentUserId && item.providerId === currentUserId,
  );

  const assignmentLabel = (item: StationQueueItem) => {
    if (!item.providerId) return t("station.specialty.unassigned");
    if (item.providerId === currentUserId) {
      return t("station.specialty.assignedToYou");
    }
    return t("station.specialty.assignedTo", {
      name: item.providerName ?? item.providerId,
    });
  };

  const refresh = async () => {
    await router.invalidate();
  };

  return (
    <div className="flex flex-col gap-6 py-6">
      <StationHandoffDialog
        areas={handoffAreas}
        onConfirm={() => setHandoffAreas(null)}
      />
      <div className="flex flex-col gap-2">
        <Link
          to="/app/station"
          search={clinicSearch}
          className="text-sm text-muted-foreground underline"
        >
          {t("station.specialty.backToHub")}
        </Link>
        <h1 className="text-2xl font-semibold">
          {department
            ? t("station.specialty.title", { name: department.name })
            : t("station.specialty.missingDepartment")}
        </h1>
        <p className="text-sm text-muted-foreground">
          {t("station.specialty.description")}
        </p>
      </div>

      <BrigadeSelect
        clinics={clinics}
        clinicId={clinicId}
        onChange={(nextClinicId) =>
          navigate({ search: { clinicId: nextClinicId } })
        }
      />

      {!department ? (
        <p>{t("station.specialty.missingDepartment")}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader>
              <CardTitle>{t("station.specialty.onDutyTitle")}</CardTitle>
              <CardDescription>
                {t("station.specialty.onDutyDescription")}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4">
              <div className="flex items-center gap-3">
                <Switch
                  id="specialty-on-duty"
                  checked={currentUserOnDuty}
                  disabled={
                    togglingDuty || !clinicId || !currentUserCanToggleDuty
                  }
                  onCheckedChange={async (checked) => {
                    if (!clinicId) return;
                    setTogglingDuty(true);
                    try {
                      await setStationSpecialtyOnDuty({
                        data: {
                          clinicId,
                          departmentId,
                          onDuty: checked,
                        },
                      });
                      await refresh();
                    } catch {
                      toast.error(t("station.specialty.onDutyFailed"));
                    } finally {
                      setTogglingDuty(false);
                    }
                  }}
                />
                <Label htmlFor="specialty-on-duty">
                  {currentUserOnDuty
                    ? t("station.specialty.onDutyToggle")
                    : t("station.specialty.offDutyToggle")}
                </Label>
              </div>
              {brigadeHasAssignments && !specialtyHasAssignments ? (
                <p className="text-sm text-muted-foreground">
                  {t("station.specialty.noStaffAssigned")}
                </p>
              ) : null}
              {brigadeHasAssignments && !currentUserAssigned ? (
                <p className="text-sm text-muted-foreground">
                  {t("station.specialty.overflowHint")}
                </p>
              ) : null}
              {brigadeHasAssignments &&
              !currentUserAssigned &&
              !currentUserCanToggleDuty ? (
                <p className="text-sm text-muted-foreground">
                  {t("station.specialty.onDutyRestricted")}
                </p>
              ) : null}
              <div className="grid gap-2">
                <p className="text-sm font-medium">
                  {t("station.specialty.onDutyListTitle")}
                </p>
                {onDutyDoctors.length === 0 ? (
                  <p className="text-sm text-muted-foreground">
                    {t("station.specialty.onDutyEmpty")}
                  </p>
                ) : (
                  onDutyDoctors.map((doctor) => (
                    <div
                      key={doctor.userId}
                      className="flex items-center justify-between rounded-lg border p-3 text-sm"
                    >
                      <span>
                        {doctor.userId === currentUserId
                          ? `${doctor.name} (${t("station.specialty.you")})`
                          : doctor.name}
                      </span>
                      <span className="text-muted-foreground">
                        {t("station.specialty.waitingCount", {
                          count: doctor.waitingCount,
                        })}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </CardContent>
          </Card>

          <Tabs defaultValue="mine">
            <TabsList>
              <TabsTrigger value="mine">
                {t("station.specialty.myQueue")}
              </TabsTrigger>
              <TabsTrigger value="all">
                {t("station.specialty.allSpecialty")}
              </TabsTrigger>
            </TabsList>
            <TabsContent value="mine">
              <QueueCard
                title={t("station.specialty.myQueue")}
                empty={t("station.specialty.myQueueEmpty")}
                items={myWaiting}
                clinicId={clinicId}
                departmentId={departmentId}
                currentUserId={currentUserId}
                reassignCandidates={reassignCandidates}
                completingId={completingId}
                claimingId={claimingId}
                reassigningId={reassigningId}
                assignmentLabel={assignmentLabel}
                formatDate={formatDate}
                t={t}
                onComplete={async (appointmentId) => {
                  if (!clinicId) return;
                  setCompletingId(appointmentId);
                  try {
                    const result = await completeStationSpecialty({
                      data: { appointmentId, clinicId, departmentId },
                    });
                    if (result.remainingAreas.length > 0) {
                      setHandoffAreas(result.remainingAreas);
                    } else {
                      toast.success(t("station.specialty.markedDone"));
                    }
                    await refresh();
                  } catch {
                    toast.error(t("station.specialty.markDoneFailed"));
                  } finally {
                    setCompletingId(null);
                  }
                }}
                onClaim={async (appointmentId) => {
                  if (!clinicId) return;
                  setClaimingId(appointmentId);
                  try {
                    await claimStationSpecialtyAppointment({
                      data: { appointmentId, clinicId, departmentId },
                    });
                    toast.success(t("station.specialty.claimed"));
                    await refresh();
                  } catch {
                    toast.error(t("station.specialty.claimFailed"));
                  } finally {
                    setClaimingId(null);
                  }
                }}
                onReassign={async (appointmentId, providerId) => {
                  if (!clinicId) return;
                  setReassigningId(appointmentId);
                  try {
                    await reassignStationSpecialtyAppointment({
                      data: {
                        appointmentId,
                        clinicId,
                        departmentId,
                        providerId,
                      },
                    });
                    toast.success(t("station.specialty.reassigned"));
                    await refresh();
                  } catch {
                    toast.error(t("station.specialty.reassignFailed"));
                  } finally {
                    setReassigningId(null);
                  }
                }}
              />
            </TabsContent>
            <TabsContent value="all">
              <QueueCard
                title={t("station.specialty.allSpecialty")}
                empty={t("station.specialty.emptyWaiting")}
                items={waiting}
                clinicId={clinicId}
                departmentId={departmentId}
                currentUserId={currentUserId}
                reassignCandidates={reassignCandidates}
                completingId={completingId}
                claimingId={claimingId}
                reassigningId={reassigningId}
                assignmentLabel={assignmentLabel}
                formatDate={formatDate}
                t={t}
                onComplete={async (appointmentId) => {
                  if (!clinicId) return;
                  setCompletingId(appointmentId);
                  try {
                    const result = await completeStationSpecialty({
                      data: { appointmentId, clinicId, departmentId },
                    });
                    if (result.remainingAreas.length > 0) {
                      setHandoffAreas(result.remainingAreas);
                    } else {
                      toast.success(t("station.specialty.markedDone"));
                    }
                    await refresh();
                  } catch {
                    toast.error(t("station.specialty.markDoneFailed"));
                  } finally {
                    setCompletingId(null);
                  }
                }}
                onClaim={async (appointmentId) => {
                  if (!clinicId) return;
                  setClaimingId(appointmentId);
                  try {
                    await claimStationSpecialtyAppointment({
                      data: { appointmentId, clinicId, departmentId },
                    });
                    toast.success(t("station.specialty.claimed"));
                    await refresh();
                  } catch {
                    toast.error(t("station.specialty.claimFailed"));
                  } finally {
                    setClaimingId(null);
                  }
                }}
                onReassign={async (appointmentId, providerId) => {
                  if (!clinicId) return;
                  setReassigningId(appointmentId);
                  try {
                    await reassignStationSpecialtyAppointment({
                      data: {
                        appointmentId,
                        clinicId,
                        departmentId,
                        providerId,
                      },
                    });
                    toast.success(t("station.specialty.reassigned"));
                    await refresh();
                  } catch {
                    toast.error(t("station.specialty.reassignFailed"));
                  } finally {
                    setReassigningId(null);
                  }
                }}
              />
            </TabsContent>
          </Tabs>

          <Card>
            <CardHeader>
              <CardTitle>{t("station.specialty.attendedTitle")}</CardTitle>
              <CardDescription>
                {attended.length === 0
                  ? t("station.specialty.emptyAttended")
                  : t("station.specialty.attendedCount", {
                      count: attended.length,
                    })}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {attended.map((item) => (
                <div
                  key={item.appointmentId}
                  className="flex flex-col gap-2 rounded-lg border p-3"
                >
                  <div className="font-medium">
                    {patientLabel(item, t("station.specialty.unknownPatient"))}
                  </div>
                  <div className="text-sm text-muted-foreground">
                    {assignmentLabel(item)}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <Button asChild variant="outline" size="sm">
                      <Link
                        to="/app/station/specialty/$departmentId/consult/$appointmentId"
                        params={{
                          departmentId,
                          appointmentId: item.appointmentId,
                        }}
                        search={clinicSearch}
                      >
                        {t("station.specialty.viewEditConsult")}
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link to="/app/patients/$id" params={{ id: item.patientId }}>
                        {t("station.specialty.openChart")}
                      </Link>
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

function QueueCard({
  title,
  empty,
  items,
  clinicId,
  departmentId,
  currentUserId,
  reassignCandidates,
  completingId,
  claimingId,
  reassigningId,
  assignmentLabel,
  formatDate,
  t,
  onComplete,
  onClaim,
  onReassign,
}: {
  title: string;
  empty: string;
  items: StationQueueItem[];
  clinicId: string | null;
  departmentId: string;
  currentUserId: string | null;
  reassignCandidates: Array<{ userId: string; name: string }>;
  completingId: string | null;
  claimingId: string | null;
  reassigningId: string | null;
  assignmentLabel: (item: StationQueueItem) => string;
  formatDate: (value: string, pattern: string) => string;
  t: (key: string, options?: Record<string, unknown>) => string;
  onComplete: (appointmentId: string) => Promise<void>;
  onClaim: (appointmentId: string) => Promise<void>;
  onReassign: (
    appointmentId: string,
    providerId: string | null,
  ) => Promise<void>;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>{title}</CardTitle>
        <CardDescription>
          {items.length === 0
            ? empty
            : t("station.hub.waiting", { count: items.length })}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-3">
        {items.map((item) => (
          <div
            key={item.appointmentId}
            className="flex flex-col gap-2 rounded-lg border p-3"
          >
            <div className="font-medium">
              {patientLabel(item, t("station.specialty.unknownPatient"))}
            </div>
            <div className="text-sm text-muted-foreground">
              {t("station.specialty.arrived", {
                time: formatDate(item.timestamp, "p"),
              })}
            </div>
            <div className="text-sm">{assignmentLabel(item)}</div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline" size="sm">
                <Link
                  to="/app/station/specialty/$departmentId/consult/$appointmentId"
                  params={{
                    departmentId,
                    appointmentId: item.appointmentId,
                  }}
                  search={clinicId ? { clinicId } : {}}
                >
                  {t("station.specialty.openConsult")}
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link to="/app/patients/$id" params={{ id: item.patientId }}>
                  {t("station.specialty.openChart")}
                </Link>
              </Button>
              {item.providerId !== currentUserId ? (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={claimingId === item.appointmentId || !clinicId}
                  onClick={() => onClaim(item.appointmentId)}
                >
                  {claimingId === item.appointmentId
                    ? t("station.specialty.claiming")
                    : t("station.specialty.claim")}
                </Button>
              ) : null}
              <Select
                value={item.providerId ?? UNASSIGNED_VALUE}
                disabled={reassigningId === item.appointmentId || !clinicId}
                onValueChange={(value) =>
                  onReassign(
                    item.appointmentId,
                    value === UNASSIGNED_VALUE ? null : value,
                  )
                }
              >
                <SelectTrigger className="w-[180px]" size="sm">
                  <SelectValue
                    placeholder={
                      reassigningId === item.appointmentId
                        ? t("station.specialty.reassigning")
                        : t("station.specialty.reassignPlaceholder")
                    }
                  />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={UNASSIGNED_VALUE}>
                    {t("station.specialty.unassigned")}
                  </SelectItem>
                  {reassignOptions(item, reassignCandidates).map((provider) => (
                    <SelectItem key={provider.userId} value={provider.userId}>
                      {provider.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                size="sm"
                disabled={completingId === item.appointmentId || !clinicId}
                onClick={() => onComplete(item.appointmentId)}
              >
                {completingId === item.appointmentId
                  ? t("station.specialty.markingDone")
                  : t("station.specialty.markDone")}
              </Button>
            </div>
          </div>
        ))}
      </CardContent>
    </Card>
  );
}
