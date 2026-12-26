import {
  Activity,
  Brain,
  Droplets,
  Heart,
  Ruler,
  Thermometer,
  Weight,
  Wind,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

/** Same responsive 2×4 layout as the Patient Chart vitals card. */
export const VITALS_CARD_GRID_CLASS =
  "grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4";

export type VitalCardKey =
  | "bp"
  | "hr"
  | "temp"
  | "o2"
  | "rr"
  | "weight"
  | "height"
  | "bmi";

export type VitalCardMeta = {
  key: VitalCardKey;
  labelKey: string;
  unitKey?: string;
  unit?: string;
  icon: LucideIcon;
  iconColor: string;
};

/**
 * Shared icon, color, label, and unit definitions for the 8 vitals cards.
 * Patient Chart, consultation, and triage all read from this list.
 */
export const VITAL_CARD_META: VitalCardMeta[] = [
  {
    key: "bp",
    labelKey: "patientsUi.vitals.bloodPressure",
    unit: "mmHg",
    icon: Heart,
    iconColor: "text-red-500",
  },
  {
    key: "hr",
    labelKey: "patientsUi.vitals.heartRate",
    unitKey: "patientsUi.vitals.beatsPerMin",
    icon: Activity,
    iconColor: "text-pink-500",
  },
  {
    key: "temp",
    labelKey: "patientsUi.vitals.temperature",
    unit: "\u00B0C",
    icon: Thermometer,
    iconColor: "text-orange-500",
  },
  {
    key: "o2",
    labelKey: "patientsUi.vitals.oxygen",
    unit: "%",
    icon: Droplets,
    iconColor: "text-blue-500",
  },
  {
    key: "rr",
    labelKey: "patientsUi.vitals.respiratoryRate",
    unitKey: "patientsUi.vitals.breathsPerMin",
    icon: Wind,
    iconColor: "text-teal-500",
  },
  {
    key: "weight",
    labelKey: "patientsUi.vitals.weight",
    unit: "kg",
    icon: Weight,
    iconColor: "text-purple-500",
  },
  {
    key: "height",
    labelKey: "patientsUi.vitals.height",
    unit: "cm",
    icon: Ruler,
    iconColor: "text-green-500",
  },
  {
    key: "bmi",
    labelKey: "patientsUi.vitals.bmi",
    unit: "kg/m\u00B2",
    icon: Brain,
    iconColor: "text-indigo-500",
  },
];

/** Format a vital value for display. Returns "—" when nil. */
export const formatVital = (value: unknown): string =>
  value === null || value === undefined || value === "" ? "—" : String(value);

export function formatBloodPressure(
  systolic: unknown,
  diastolic: unknown,
): string {
  return systolic && diastolic ? `${systolic}/${diastolic}` : "—";
}

export function formatBmiValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  const parsed =
    typeof value === "number" ? value : Number.parseFloat(String(value));
  return Number.isFinite(parsed) ? parsed.toFixed(1) : "—";
}

export type VitalsCardRecord = {
  systolic_bp?: unknown;
  diastolic_bp?: unknown;
  heart_rate?: unknown;
  temperature_celsius?: unknown;
  oxygen_saturation?: unknown;
  respiratory_rate?: unknown;
  weight_kg?: unknown;
  height_cm?: unknown;
  bmi?: unknown;
  timestamp?: unknown;
};

export function vitalCardDisplayValue(
  key: VitalCardKey,
  vital: VitalsCardRecord,
  bmiOverride?: unknown,
): string {
  switch (key) {
    case "bp":
      return formatBloodPressure(vital.systolic_bp, vital.diastolic_bp);
    case "hr":
      return formatVital(vital.heart_rate);
    case "temp":
      return formatVital(vital.temperature_celsius);
    case "o2":
      return formatVital(vital.oxygen_saturation);
    case "rr":
      return formatVital(vital.respiratory_rate);
    case "weight":
      return formatVital(vital.weight_kg);
    case "height":
      return formatVital(vital.height_cm);
    case "bmi":
      return formatBmiValue(
        bmiOverride !== undefined ? bmiOverride : vital.bmi,
      );
  }
}
