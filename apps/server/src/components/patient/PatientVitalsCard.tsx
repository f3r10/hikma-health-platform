import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Heart,
  Activity,
  Thermometer,
  Droplets,
  Wind,
  Brain,
  Ruler,
  Weight,
} from "lucide-react";
import { PediatricGrowthPanel } from "@/components/growth/pediatric-growth-panel";
import { useAppTranslation } from "@/i18n/use-app-translation";
import type PatientVital from "@/models/patient-vital";
import { classifyAdultBmi } from "@hikmahealth/common";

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
    asOf:
      asOf == null
        ? null
        : asOf instanceof Date
          ? asOf
          : new Date(asOf),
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

/** Format a vital value for display. Returns "—" when nil. */
export const formatVital = (value: unknown): string =>
  value === null || value === undefined || value === "" ? "—" : String(value);

type VitalDef = {
  key: string;
  labelKey: string;
  unitKey?: string;
  unit?: string;
  icon: React.ElementType;
  iconColor: string;
  getValue: (v: VitalEncoded) => string;
};

const vitalDefs: VitalDef[] = [
  {
    key: "bp",
    labelKey: "patientsUi.vitals.bloodPressure",
    unit: "mmHg",
    icon: Heart,
    iconColor: "text-red-500",
    getValue: (v) =>
      v.systolic_bp && v.diastolic_bp
        ? `${v.systolic_bp}/${v.diastolic_bp}`
        : "—",
  },
  {
    key: "hr",
    labelKey: "patientsUi.vitals.heartRate",
    unitKey: "patientsUi.vitals.beatsPerMin",
    icon: Activity,
    iconColor: "text-pink-500",
    getValue: (v) => formatVital(v.heart_rate),
  },
  {
    key: "temp",
    labelKey: "patientsUi.vitals.temperature",
    unit: "\u00B0C",
    icon: Thermometer,
    iconColor: "text-orange-500",
    getValue: (v) => formatVital(v.temperature_celsius),
  },
  {
    key: "o2",
    labelKey: "patientsUi.vitals.oxygen",
    unit: "%",
    icon: Droplets,
    iconColor: "text-blue-500",
    getValue: (v) => formatVital(v.oxygen_saturation),
  },
  {
    key: "rr",
    labelKey: "patientsUi.vitals.respiratoryRate",
    unitKey: "patientsUi.vitals.breathsPerMin",
    icon: Wind,
    iconColor: "text-teal-500",
    getValue: (v) => formatVital(v.respiratory_rate),
  },
  {
    key: "weight",
    labelKey: "patientsUi.vitals.weight",
    unit: "kg",
    icon: Weight,
    iconColor: "text-purple-500",
    getValue: (v) => formatVital(v.weight_kg),
  },
  {
    key: "height",
    labelKey: "patientsUi.vitals.height",
    unit: "cm",
    icon: Ruler,
    iconColor: "text-green-500",
    getValue: (v) => formatVital(v.height_cm),
  },
  {
    key: "bmi",
    labelKey: "patientsUi.vitals.bmi",
    unit: "kg/m\u00B2",
    icon: Brain,
    iconColor: "text-indigo-500",
    getValue: (v) =>
      v.bmi ? parseFloat(v.bmi as string).toFixed(1) : "—",
  },
];

function VitalTile({
  def,
  vital,
  dateOfBirth,
}: {
  def: VitalDef;
  vital: VitalEncoded;
  dateOfBirth?: Date | string | null;
}) {
  const { t } = useAppTranslation();
  const Icon = def.icon;
  return (
    <div className="p-4 border rounded-lg">
      <div className="flex items-center mb-2">
        <Icon className={`h-4 w-4 ${def.iconColor} mr-2`} />
        <span className="text-sm font-medium">{t(def.labelKey)}</span>
      </div>
      <p className="text-2xl font-bold">{def.getValue(vital)}</p>
      {def.key === "bmi" && (
        <AdultBmiBadge
          className="mt-1"
          bmi={vital.bmi}
          heightCm={vital.height_cm}
          weightKg={vital.weight_kg}
          dateOfBirth={dateOfBirth}
          asOf={vital.timestamp}
        />
      )}
      <p className="text-xs text-muted-foreground">
        {def.unitKey ? t(def.unitKey) : def.unit}
      </p>
    </div>
  );
}

export function PatientVitalsCard({
  vital,
  dateOfBirth,
  sex,
  history = [],
}: Props) {
  const { t, formatDate } = useAppTranslation();
  const previous = history.filter((entry) => entry.id !== vital?.id);
  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between">
          <CardTitle className="text-lg">{t("patientsUi.vitals.title")}</CardTitle>
          {vital && (
            <span className="text-sm text-muted-foreground">
              {t("patientsUi.vitals.lastRecorded", {
                date: formatDate(
                  new Date(vital.timestamp),
                  "MMM dd, yyyy HH:mm",
                ),
              })}
            </span>
          )}
        </div>
      </CardHeader>
      <CardContent>
        {vital ? (
          <div className="grid gap-4">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
              {vitalDefs.map((def) => (
                <VitalTile
                  key={def.key}
                  def={def}
                  vital={vital}
                  dateOfBirth={dateOfBirth}
                />
              ))}
            </div>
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
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            {t("patientsUi.vitals.empty")}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
