import { PediatricGrowthPanel } from "@/components/growth/pediatric-growth-panel";
import { AdultBmiBadge } from "@/components/patient/PatientVitalsCard";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { displayBmi } from "@/lib/adult-bmi-display";
import { assessPediatricGrowth, classifyAdultBmi } from "@hikmahealth/common";

type Props = {
  heightCm?: unknown;
  weightKg?: unknown;
  storedBmi?: unknown;
  dateOfBirth?: Date | string | null;
  sex?: string | null;
  asOf?: Date | string | null;
};

/**
 * Live or saved BMI with the adult WHO category. The number shows whenever
 * height and weight (or a stored BMI) are present. The category badge is
 * omitted under 18, when the date of birth is missing, or when a measurement
 * is missing. Children under 18 also get offline WHO growth badges and curves
 * when sex, date of birth, and at least one measurement are present.
 */
export function StationBmiReadout({
  heightCm,
  weightKg,
  storedBmi,
  dateOfBirth,
  sex,
  asOf,
}: Props) {
  const { t } = useAppTranslation();
  const bmi = displayBmi(storedBmi, heightCm, weightKg);

  const classification = classifyAdultBmi({
    bmi,
    heightCm: heightCm as number | string | null,
    weightKg: weightKg as number | string | null,
    dateOfBirth: dateOfBirth ?? null,
    asOf: asOf == null ? null : asOf instanceof Date ? asOf : new Date(asOf),
  });

  const pediatric = assessPediatricGrowth({
    sex,
    dateOfBirth: dateOfBirth ?? null,
    heightCm: heightCm as number | string | null,
    weightKg: weightKg as number | string | null,
    bmi,
    asOf: asOf ?? null,
  });

  if (bmi == null && !pediatric) return null;

  return (
    <div className="grid gap-3" data-testid="station-bmi">
      {bmi != null && (
        <div className="grid gap-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {t("patientsUi.vitals.bmi")}
            </span>
            <span className="font-medium" data-testid="station-bmi-value">
              {bmi.toFixed(1)} kg/m²
            </span>
            <AdultBmiBadge
              bmi={bmi}
              heightCm={heightCm}
              weightKg={weightKg}
              dateOfBirth={dateOfBirth}
              asOf={asOf}
            />
          </div>
          {!classification && (
            <p
              className="text-xs text-muted-foreground"
              data-testid="station-bmi-note"
            >
              {dateOfBirth
                ? t("patientsUi.bmiNote.adultOnly")
                : t("patientsUi.bmiNote.needsDob")}
            </p>
          )}
        </div>
      )}
      <PediatricGrowthPanel
        sex={sex}
        dateOfBirth={dateOfBirth}
        heightCm={heightCm}
        weightKg={weightKg}
        bmi={bmi}
        asOf={asOf}
        compact
      />
    </div>
  );
}
