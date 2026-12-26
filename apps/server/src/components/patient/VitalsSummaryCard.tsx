import { VitalsCardGrid } from "@/components/patient/VitalsCardGrid";
import type { VitalsCardRecord } from "@/components/patient/vitals-card-meta";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { useAppTranslation } from "@/i18n/use-app-translation";
import type { ReactNode } from "react";

type Props = {
  title: string;
  vital: VitalsCardRecord | null;
  dateOfBirth?: Date | string | null;
  emptyMessage: string;
  description?: string;
  computeMissingBmi?: boolean;
  children?: ReactNode;
};

function timestampDate(value: unknown): Date | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return value;
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

/** Outer vitals card: title, last-recorded timestamp, and the 2×4 grid. */
export function VitalsSummaryCard({
  title,
  vital,
  dateOfBirth,
  emptyMessage,
  description,
  computeMissingBmi = false,
  children,
}: Props) {
  const { t, formatDate } = useAppTranslation();
  const recordedAt = vital ? timestampDate(vital.timestamp) : null;

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-3">
          <CardTitle className="text-lg">{title}</CardTitle>
          {recordedAt && (
            <span className="text-sm text-muted-foreground">
              {t("patientsUi.vitals.lastRecorded", {
                date: formatDate(recordedAt, "MMM dd, yyyy HH:mm"),
              })}
            </span>
          )}
        </div>
        {description ? <CardDescription>{description}</CardDescription> : null}
      </CardHeader>
      <CardContent>
        {vital ? (
          <div className="grid gap-4">
            <VitalsCardGrid
              vital={vital}
              dateOfBirth={dateOfBirth}
              computeMissingBmi={computeMissingBmi}
            />
            {children}
          </div>
        ) : (
          <div className="text-center py-8 text-muted-foreground">
            {emptyMessage}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
