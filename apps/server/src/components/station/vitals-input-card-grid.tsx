import { AdultBmiBadge } from "@/components/patient/adult-bmi-badge";
import {
  VITALS_CARD_GRID_CLASS,
  VITAL_CARD_META,
  type VitalCardMeta,
  formatBmiValue,
} from "@/components/patient/vitals-card-meta";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { displayBmi } from "@/lib/adult-bmi-display";
import type { StationVitalsInput } from "@/lib/station-flow";

type NumericVitalKey = Exclude<
  keyof StationVitalsInput,
  "bp_position" | "pulse_rate" | "pain_level"
>;

type Props = {
  values: StationVitalsInput;
  onChange: (key: NumericVitalKey, value: string) => void;
  dateOfBirth?: Date | string | null;
};

const INPUT_FIELD = {
  hr: { key: "heart_rate", id: "triage-heart-rate" },
  temp: { key: "temperature_celsius", id: "triage-temperature" },
  o2: { key: "oxygen_saturation", id: "triage-oxygen" },
  rr: { key: "respiratory_rate", id: "triage-respiratory-rate" },
  weight: { key: "weight_kg", id: "triage-weight" },
  height: { key: "height_cm", id: "triage-height" },
} as const satisfies Record<
  Exclude<VitalCardMeta["key"], "bp" | "bmi">,
  { key: NumericVitalKey; id: string }
>;

function displayInputValue(value: number | null | undefined): string {
  return value === null || value === undefined ? "" : String(value);
}

function CardHeaderRow({ meta }: { meta: VitalCardMeta }) {
  const { t } = useAppTranslation();
  const Icon = meta.icon;
  return (
    <div className="flex items-center mb-2">
      <Icon className={`h-4 w-4 ${meta.iconColor} mr-2`} />
      <span className="text-sm font-medium">{t(meta.labelKey)}</span>
    </div>
  );
}

/** Editable 2×4 vitals cards for Enfermería / Triaje, with live BMI. */
export function VitalsInputCardGrid({ values, onChange, dateOfBirth }: Props) {
  const { t } = useAppTranslation();
  const liveBmi = displayBmi(null, values.height_cm, values.weight_kg);

  return (
    <div
      className={VITALS_CARD_GRID_CLASS}
      data-testid="vitals-input-card-grid"
    >
      {VITAL_CARD_META.map((meta) => {
        const unit = meta.unitKey ? t(meta.unitKey) : meta.unit;
        return (
          <div
            key={meta.key}
            className="p-4 border rounded-lg"
            data-testid={`vital-input-card-${meta.key}`}
          >
            <CardHeaderRow meta={meta} />

            {meta.key === "bp" ? (
              <div className="grid grid-cols-2 gap-2">
                <div className="grid gap-1">
                  <Label htmlFor="triage-systolic-bp" className="text-xs">
                    {t("station.triage.systolic")}
                  </Label>
                  <Input
                    id="triage-systolic-bp"
                    type="number"
                    inputMode="decimal"
                    value={displayInputValue(values.systolic_bp)}
                    onChange={(event) =>
                      onChange("systolic_bp", event.target.value)
                    }
                  />
                </div>
                <div className="grid gap-1">
                  <Label htmlFor="triage-diastolic-bp" className="text-xs">
                    {t("station.triage.diastolic")}
                  </Label>
                  <Input
                    id="triage-diastolic-bp"
                    type="number"
                    inputMode="decimal"
                    value={displayInputValue(values.diastolic_bp)}
                    onChange={(event) =>
                      onChange("diastolic_bp", event.target.value)
                    }
                  />
                </div>
              </div>
            ) : meta.key === "bmi" ? (
              <>
                <p
                  className="text-2xl font-bold"
                  data-testid="triage-bmi-value"
                >
                  {formatBmiValue(liveBmi)}
                </p>
                <AdultBmiBadge
                  className="mt-1"
                  bmi={liveBmi}
                  heightCm={values.height_cm}
                  weightKg={values.weight_kg}
                  dateOfBirth={dateOfBirth}
                />
              </>
            ) : (
              <div className="grid gap-1">
                <Label htmlFor={INPUT_FIELD[meta.key].id} className="sr-only">
                  {t(meta.labelKey)}
                </Label>
                <Input
                  id={INPUT_FIELD[meta.key].id}
                  type="number"
                  inputMode="decimal"
                  value={displayInputValue(values[INPUT_FIELD[meta.key].key])}
                  onChange={(event) =>
                    onChange(INPUT_FIELD[meta.key].key, event.target.value)
                  }
                />
              </div>
            )}

            <p className="text-xs text-muted-foreground mt-2">{unit}</p>
          </div>
        );
      })}
    </div>
  );
}
