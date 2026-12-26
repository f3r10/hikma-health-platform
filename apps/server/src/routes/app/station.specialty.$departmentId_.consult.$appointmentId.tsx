import { ConsultationWorkspaceView } from "@/components/station/consultation-workspace";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";
import { getCurrentUser } from "@/lib/server-functions/auth";
import { getStationConsultation } from "@/lib/server-functions/station-consultation";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useAppTranslation } from "@/i18n/use-app-translation";

export const Route = createFileRoute(
  "/app/station/specialty/$departmentId_/consult/$appointmentId",
)({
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
    return getStationConsultation({
      data: {
        clinicId: deps.clinicId ?? null,
        userClinicId,
        departmentId: params.departmentId,
        appointmentId: params.appointmentId,
      },
    });
  },
  component: StationConsultationPage,
});

function StationConsultationPage() {
  const { t } = useAppTranslation();
  const { clinicId, workspace, viewer } = Route.useLoaderData();
  const { departmentId } = Route.useParams();

  if (!clinicId || !workspace) {
    return (
      <div className="py-6">
        <Link
          to="/app/station/specialty/$departmentId"
          params={{ departmentId }}
          className="text-sm text-muted-foreground underline"
        >
          {t("station.consult.backToQueue")}
        </Link>
        <p className="mt-4">{t("station.consult.missing")}</p>
      </div>
    );
  }

  return (
    <ConsultationWorkspaceView
      clinicId={clinicId}
      departmentId={departmentId}
      workspace={workspace}
      viewer={viewer}
    />
  );
}
