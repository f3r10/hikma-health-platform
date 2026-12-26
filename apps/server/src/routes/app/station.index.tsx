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
import { getStationBootstrap } from "@/lib/server-functions/station";
import type { StationCard } from "@/lib/station-flow";
import { createFileRoute, Link } from "@tanstack/react-router";
import { Activity, Pill, Stethoscope } from "lucide-react";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/app/station/")({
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
    return getStationBootstrap({
      data: { clinicId: deps.clinicId ?? null, userClinicId },
    });
  },
  component: StationHubPage,
});

function cardTitle(
  card: StationCard,
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  if (card.kind === "triage") return t("station.hub.triageTitle");
  if (card.kind === "pharmacy") return t("station.hub.pharmacyTitle");
  return card.name;
}

function cardDescription(
  card: StationCard,
  t: (key: string, options?: Record<string, unknown>) => string,
) {
  if (card.kind === "triage") return t("station.hub.triageDescription");
  if (card.kind === "pharmacy") return t("station.hub.pharmacyDescription");
  return t("station.hub.specialtyDescription");
}

function StationHubPage() {
  const { t } = useAppTranslation();
  const { clinics, clinicId, hub } = Route.useLoaderData();
  const navigate = Route.useNavigate();

  const openSearch = clinicId ? { clinicId } : {};

  return (
    <div className="flex flex-col gap-6 py-6">
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold">{t("station.hub.title")}</h1>
        <p className="text-sm text-muted-foreground">
          {t("station.hub.description")}
        </p>
      </div>

      {clinics.length === 0 ? (
        <p>{t("station.hub.noBrigades")}</p>
      ) : (
        <BrigadeSelect
          clinics={clinics}
          clinicId={clinicId}
          onChange={(nextClinicId) =>
            navigate({ search: { clinicId: nextClinicId } })
          }
        />
      )}

      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {(hub?.cards ?? []).map((card) => {
          const waitingLabel =
            card.waitingCount > 0
              ? t("station.hub.waiting", { count: card.waitingCount })
              : t("station.hub.waitingNone");
          const icon =
            card.kind === "triage" ? (
              <Activity className="h-5 w-5" />
            ) : card.kind === "pharmacy" ? (
              <Pill className="h-5 w-5" />
            ) : (
              <Stethoscope className="h-5 w-5" />
            );

          const link =
            card.kind === "triage" ? (
              <Link to="/app/station/triage" search={openSearch}>
                {t("station.hub.openStation")}
              </Link>
            ) : card.kind === "pharmacy" ? (
              <Link to="/app/station/pharmacy" search={openSearch}>
                {t("station.hub.openStation")}
              </Link>
            ) : (
              <Link
                to="/app/station/specialty/$departmentId"
                params={{ departmentId: card.departmentId ?? card.id }}
                search={openSearch}
              >
                {t("station.hub.openStation")}
              </Link>
            );

          return (
            <Card
              key={card.id}
              className={cn(
                card.assigned && "border-primary ring-2 ring-primary/30",
              )}
            >
              <CardHeader className="flex flex-row items-start justify-between gap-3">
                <div className="grid gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <CardTitle>{cardTitle(card, t)}</CardTitle>
                    {card.assigned ? (
                      <Badge>{t("station.hub.yourStation")}</Badge>
                    ) : null}
                  </div>
                  <CardDescription>{cardDescription(card, t)}</CardDescription>
                </div>
                <div className="text-muted-foreground">{icon}</div>
              </CardHeader>
              <CardContent className="flex items-center justify-between gap-3">
                <p className="text-sm font-medium">{waitingLabel}</p>
                <Button asChild size="sm">
                  {link}
                </Button>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}
