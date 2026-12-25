import { BrigadeSelect } from "@/components/station/brigade-select";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { getCurrentUser } from "@/lib/server-functions/auth";
import {
  completeStationSpecialty,
  getStationSpecialtyQueue,
} from "@/lib/server-functions/station";
import type { StationQueueItem } from "@/lib/station-flow";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { toast } from "sonner";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";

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

function patientLabel(
  item: StationQueueItem,
  unknownLabel: string,
): string {
  const name = `${item.givenName ?? ""} ${item.surname ?? ""}`.trim();
  return name || unknownLabel;
}

function StationSpecialtyPage() {
  const { t, formatDate } = useAppTranslation();
  const { clinics, clinicId, department, waiting, attended } =
    Route.useLoaderData();
  const { departmentId } = Route.useParams();
  const navigate = Route.useNavigate();
  const router = useRouter();
  const [completingId, setCompletingId] = useState<string | null>(null);
  const clinicSearch = clinicId ? { clinicId } : {};

  return (
    <div className="flex flex-col gap-6 py-6">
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
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>{t("station.specialty.waitingTitle")}</CardTitle>
              <CardDescription>
                {waiting.length === 0
                  ? t("station.specialty.emptyWaiting")
                  : t("station.hub.waiting", { count: waiting.length })}
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-3">
              {waiting.map((item) => (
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
                        {t("station.specialty.openConsult")}
                      </Link>
                    </Button>
                    <Button asChild variant="outline" size="sm">
                      <Link
                        to="/app/patients/$id"
                        params={{ id: item.patientId }}
                      >
                        {t("station.specialty.openChart")}
                      </Link>
                    </Button>
                    <Button
                      size="sm"
                      disabled={completingId === item.appointmentId || !clinicId}
                      onClick={async () => {
                        if (!clinicId) return;
                        setCompletingId(item.appointmentId);
                        try {
                          await completeStationSpecialty({
                            data: {
                              appointmentId: item.appointmentId,
                              clinicId,
                              departmentId,
                            },
                          });
                          toast.success(t("station.specialty.markedDone"));
                          await router.invalidate();
                        } catch {
                          toast.error(t("station.specialty.markDoneFailed"));
                        } finally {
                          setCompletingId(null);
                        }
                      }}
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
                        {t("station.specialty.openConsult")}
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
