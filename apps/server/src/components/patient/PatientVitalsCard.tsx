import { PediatricGrowthPanel } from "@/components/growth/pediatric-growth-panel";
import { AdultBmiBadge } from "@/components/patient/adult-bmi-badge";
import { VitalsSummaryCard } from "@/components/patient/VitalsSummaryCard";
import { formatVital } from "@/components/patient/vitals-card-meta";
import { useAppTranslation } from "@/i18n/use-app-translation";
import type PatientVital from "@/models/patient-vital";

type VitalEncoded = typeof PatientVital.PatientVitalSchema.Encoded;

type Props = {
  vital: VitalEncoded | null;
  /**
   * Civil date of birth. Adult categories are omitted when this is missing,
   * or when the patient was under 18 on the day the vital was recorded.
   */
  dateOfBirth?: Date | string | null;
  sex?: string | null;
  history?: VitalEncoded[];
};

export { AdultBmiBadge, formatVital };

export function PatientVitalsCard({
  vital,
  dateOfBirth,
  sex,
  history = [],
}: Props) {
  const { t } = useAppTranslation();
  const previous = history.filter((entry) => entry.id !== vital?.id);
  return (
    <VitalsSummaryCard
      title={t("patientsUi.vitals.title")}
      vital={vital}
      dateOfBirth={dateOfBirth}
      emptyMessage={t("patientsUi.vitals.empty")}
    >
      {vital ? (
        <PediatricGrowthPanel
          sex={sex}
          dateOfBirth={dateOfBirth}
          heightCm={vital.height_cm}
          weightKg={vital.weight_kg}
          bmi={vital.bmi}
          asOf={vital.timestamp}
          history={previous.map((entry) => ({
            timestamp: entry.timestamp,
            heightCm: entry.height_cm,
            weightKg: entry.weight_kg,
            bmi: entry.bmi,
          }))}
        />
      ) : null}
    </VitalsSummaryCard>
  );
}
