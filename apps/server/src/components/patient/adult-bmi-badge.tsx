import { useAppTranslation } from "@/i18n/use-app-translation";
import { classifyAdultBmi } from "@hikmahealth/common";

function finiteNumber(value: unknown): number | null {
  if (typeof value === "string") {
    if (value.trim() === "") return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return typeof value === "number" && Number.isFinite(value) ? value : null;
}

/** WHO category label. Nothing for a child, an unknown age, or a missing measurement. */
export function AdultBmiBadge({
  bmi,
  heightCm,
  weightKg,
  dateOfBirth,
  asOf,
  className,
}: {
  bmi: unknown;
  heightCm: unknown;
  weightKg: unknown;
  dateOfBirth?: Date | string | null;
  asOf?: Date | string | null;
  className?: string;
}) {
  const { t } = useAppTranslation();
  const classification = classifyAdultBmi({
    bmi: finiteNumber(bmi),
    heightCm: finiteNumber(heightCm),
    weightKg: finiteNumber(weightKg),
    dateOfBirth: dateOfBirth ?? null,
    asOf: asOf == null ? null : asOf instanceof Date ? asOf : new Date(asOf),
  });
  if (!classification) return null;

  return (
    <span
      data-testid="bmi-category"
      className={`inline-block rounded border px-1.5 py-0.5 text-xs font-semibold ${className ?? ""}`}
      style={{
        color: classification.color,
        backgroundColor: classification.backgroundColor,
        borderColor: classification.color,
      }}
    >
      {t(`patientsUi.bmiCategory.${classification.category}`)}
    </span>
  );
}
