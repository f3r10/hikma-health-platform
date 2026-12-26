import { AdultBmiBadge } from "@/components/patient/adult-bmi-badge";
import {
  VITALS_CARD_GRID_CLASS,
  VITAL_CARD_META,
  type VitalsCardRecord,
  vitalCardDisplayValue,
} from "@/components/patient/vitals-card-meta";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { displayBmi } from "@/lib/adult-bmi-display";

type Props = {
  vital: VitalsCardRecord;
  dateOfBirth?: Date | string | null;
  /** When true, compute BMI from height and weight if a stored value is missing. */
  computeMissingBmi?: boolean;
};

function VitalTile({
  meta,
  vital,
  dateOfBirth,
  bmi,
}: {
  meta: (typeof VITAL_CARD_META)[number];
  vital: VitalsCardRecord;
  dateOfBirth?: Date | string | null;
  bmi: unknown;
}) {
  const { t } = useAppTranslation();
  const Icon = meta.icon;
  return (
    <div
      className="p-4 border rounded-lg"
      data-testid={`vital-card-${meta.key}`}
    >
      <div className="flex items-center mb-2">
        <Icon className={`h-4 w-4 ${meta.iconColor} mr-2`} />
        <span className="text-sm font-medium">{t(meta.labelKey)}</span>
      </div>
      <p className="text-2xl font-bold">
        {vitalCardDisplayValue(
          meta.key,
          vital,
          meta.key === "bmi" ? bmi : undefined,
        )}
      </p>
      {meta.key === "bmi" && (
        <AdultBmiBadge
          className="mt-1"
          bmi={bmi}
          heightCm={vital.height_cm}
          weightKg={vital.weight_kg}
          dateOfBirth={dateOfBirth}
          asOf={
            vital.timestamp instanceof Date ||
            typeof vital.timestamp === "string"
              ? vital.timestamp
              : null
          }
        />
      )}
      <p className="text-xs text-muted-foreground">
        {meta.unitKey ? t(meta.unitKey) : meta.unit}
      </p>
    </div>
  );
}

/** Read-only 2×4 vitals cards used by Patient Chart and consultation. */
export function VitalsCardGrid({
  vital,
  dateOfBirth,
  computeMissingBmi = false,
}: Props) {
  const computed = computeMissingBmi
    ? displayBmi(vital.bmi, vital.height_cm, vital.weight_kg)
    : null;
  const bmi =
    computed != null
      ? computed
      : vital.bmi === null || vital.bmi === undefined || vital.bmi === ""
        ? null
        : vital.bmi;

  return (
    <div className={VITALS_CARD_GRID_CLASS} data-testid="vitals-card-grid">
      {VITAL_CARD_META.map((meta) => (
        <VitalTile
          key={meta.key}
          meta={meta}
          vital={vital}
          dateOfBirth={dateOfBirth}
          bmi={bmi}
        />
      ))}
    </div>
  );
}
