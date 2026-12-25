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
import { getStationPharmacyQueue } from "@/lib/server-functions/station";
import { createFileRoute, Link } from "@tanstack/react-router";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";

export const Route = createFileRoute("/app/station/pharmacy")({
  beforeLoad: requireClinicalRoute,
  validateSearch: (search: Record<string, unknown>) => ({
    clinicId:
      typeof search.clinicId === "string" && search.clinicId.length > 0
        ? search.clinicId
        : undefined,
  }),
  loaderDeps: ({ search: { clinicId } }) => ({ clinicId }),
  loader: async ({ deps }) => {
    const user = await getCurrentUser();
    const userClinicId =
      user && typeof user.clinic_id === "string" ? user.clinic_id : null;
    return getStationPharmacyQueue({
      data: { clinicId: deps.clinicId ?? null, userClinicId },
    });
  },
  component: StationPharmacyPage,
});

function StationPharmacyPage() {
  const { t } = useAppTranslation();
  const { clinics, clinicId, items } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const clinicSearch = clinicId ? { clinicId } : {};

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-2">
        <Link
          to="/app/station"
          search={clinicSearch}
          className="text-sm text-muted-foreground underline"
        >
          {t("station.pharmacy.backToHub")}
        </Link>
        <h1 className="text-2xl font-semibold">{t("station.pharmacy.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("station.pharmacy.description")}
        </p>
      </div>

      <BrigadeSelect
        clinics={clinics}
        clinicId={clinicId}
        onChange={(nextClinicId) =>
          navigate({ search: { clinicId: nextClinicId } })
        }
      />

      <div>
        <Button asChild variant="outline">
          <Link to="/app/prescriptions">{t("station.pharmacy.openPrescriptions")}</Link>
        </Button>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>{t("station.pharmacy.title")}</CardTitle>
          <CardDescription>
            {items.length === 0
              ? t("station.pharmacy.empty")
              : t("station.hub.waiting", { count: items.length })}
          </CardDescription>
        </CardHeader>
        <CardContent className="grid gap-3">
          {items.map((item) => {
            const name =
              `${item.givenName ?? ""} ${item.surname ?? ""}`.trim() ||
              t("station.pharmacy.unknownPatient");
            return (
              <div
                key={item.prescriptionId}
                className="flex items-center justify-between gap-3 rounded-lg border p-3"
              >
                <div>
                  <div className="font-medium">{name}</div>
                  <div className="text-sm text-muted-foreground">
                    {t("station.pharmacy.pending")}
                  </div>
                </div>
                <Button asChild variant="outline" size="sm">
                  <Link to="/app/patients/$id" params={{ id: item.patientId }}>
                    {t("station.pharmacy.openChart")}
                  </Link>
                </Button>
              </div>
            );
          })}
        </CardContent>
      </Card>
    </div>
  );
}
