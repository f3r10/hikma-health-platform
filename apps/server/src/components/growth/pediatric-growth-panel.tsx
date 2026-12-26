import {
  WhoGrowthChart,
  type WhoChartMarker,
} from "@/components/growth/who-growth-chart";
import { useAppTranslation } from "@/i18n/use-app-translation";
import {
  assessPediatricGrowth,
  buildWhoGrowthCurve,
  type PediatricIndicatorResult,
  type WhoIndicatorId,
} from "@hikmahealth/common";

export type PediatricVitalPoint = {
  timestamp?: Date | string | null;
  heightCm?: unknown;
  weightKg?: unknown;
  bmi?: unknown;
};

type Props = {
  sex?: string | null;
  dateOfBirth?: Date | string | null;
  heightCm?: unknown;
  weightKg?: unknown;
  bmi?: unknown;
  asOf?: Date | string | null;
  history?: PediatricVitalPoint[];
  compact?: boolean;
};

function asNumber(value: unknown): number | null {
  if (typeof value === "string") {
    if (value.trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

function asDate(value: Date | string | null | undefined): Date | null {
  if (value == null) return null;
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? null : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function PediatricGrowthBadge({
  result,
}: {
  result: PediatricIndicatorResult;
}) {
  const { t } = useAppTranslation();
  const { classification } = result;
  return (
    <span
      data-testid={`oms-badge-${result.indicator}`}
      className="inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-semibold"
      style={{
        color: classification.color,
        backgroundColor: classification.backgroundColor,
        borderColor: classification.color,
      }}
    >
      <span className="font-medium opacity-80">
        {t(`patientsUi.oms.indicator.${result.indicator}`)}
      </span>
      {t(`patientsUi.oms.category.${classification.category}`)}
      <span className="font-normal opacity-80">
        z {Math.abs(result.z) < 0.005 ? "0.00" : result.z.toFixed(2)}
      </span>
    </span>
  );
}

/**
 * Display-only WHO pediatric growth badges and SVG curves.
 * Renders nothing for adults, missing sex/DOB, or missing measurements.
 */
export function PediatricGrowthPanel({
  sex,
  dateOfBirth,
  heightCm,
  weightKg,
  bmi,
  asOf,
  history = [],
  compact = false,
}: Props) {
  const { t } = useAppTranslation();
  const assessment = assessPediatricGrowth({
    sex,
    dateOfBirth,
    heightCm: asNumber(heightCm),
    weightKg: asNumber(weightKg),
    bmi: asNumber(bmi),
    asOf: asOf ?? null,
  });

  if (!assessment) return null;

  const currentAsOf = asDate(asOf) ?? new Date();

  return (
    <div className="grid gap-3" data-testid="oms-growth-panel">
      <div>
        <p className="text-sm font-medium">{t("patientsUi.oms.title")}</p>
        <p className="text-xs text-muted-foreground">
          {t("patientsUi.oms.subtitle", {
            months: assessment.ageMonths.toFixed(1),
          })}
        </p>
      </div>
      <div className="flex flex-wrap gap-2" data-testid="oms-badges">
        {assessment.indicators.map((result) => (
          <PediatricGrowthBadge key={result.indicator} result={result} />
        ))}
      </div>
      <div
        className={
          compact
            ? "grid grid-cols-1 gap-4"
            : "grid grid-cols-1 gap-4 lg:grid-cols-2"
        }
      >
        {assessment.indicators.map((result) => {
          const curve = buildWhoGrowthCurve({
            indicator: result.indicator,
            sex: assessment.sex,
            ageMonths: assessment.ageMonths,
          });
          if (!curve) return null;

          const markers: WhoChartMarker[] = [];
          for (const point of history) {
            const marker = historyMarker({
              indicator: result.indicator,
              sex,
              dateOfBirth,
              point,
            });
            if (marker) markers.push(marker);
          }
          markers.sort((a, b) => a.x - b.x);

          const currentMarker = historyMarker({
            indicator: result.indicator,
            sex,
            dateOfBirth,
            point: {
              timestamp: currentAsOf,
              heightCm,
              weightKg,
              bmi,
            },
            current: true,
          });
          if (currentMarker) markers.push(currentMarker);

          return (
            <WhoGrowthChart
              key={result.indicator}
              curve={curve}
              markers={markers}
              title={t(`patientsUi.oms.chart.${result.indicator}`)}
              xLabel={
                curve.xUnit === "cm"
                  ? t("patientsUi.oms.axis.lengthCm")
                  : t("patientsUi.oms.axis.ageMonths")
              }
              yLabel={t(`patientsUi.oms.axis.${result.indicator}`)}
              legend={{
                sd3: t("patientsUi.oms.legend.sd3"),
                sd2: t("patientsUi.oms.legend.sd2"),
                sd1: t("patientsUi.oms.legend.sd1"),
                median: t("patientsUi.oms.legend.median"),
                child: t("patientsUi.oms.legend.child"),
                history: t("patientsUi.oms.legend.history"),
              }}
            />
          );
        })}
      </div>
    </div>
  );
}

function historyMarker(input: {
  indicator: WhoIndicatorId;
  sex?: string | null;
  dateOfBirth?: Date | string | null;
  point: PediatricVitalPoint;
  current?: boolean;
}): WhoChartMarker | null {
  const assessment = assessPediatricGrowth({
    sex: input.sex,
    dateOfBirth: input.dateOfBirth,
    heightCm: asNumber(input.point.heightCm),
    weightKg: asNumber(input.point.weightKg),
    bmi: asNumber(input.point.bmi),
    asOf: input.point.timestamp ?? null,
  });
  if (!assessment) return null;
  const scored = assessment.indicators.find(
    (entry) => entry.indicator === input.indicator,
  );
  if (!scored) return null;

  const curveX =
    input.indicator === "wfl" || input.indicator === "wfh"
      ? asNumber(input.point.heightCm)
      : assessment.ageMonths;
  if (curveX == null) return null;

  return {
    x: curveX,
    y: scored.measurement,
    current: input.current,
  };
}
