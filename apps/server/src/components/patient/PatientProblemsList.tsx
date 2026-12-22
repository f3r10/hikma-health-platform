import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import type PatientProblem from "@/models/patient-problem";
import type { Pagination } from "@/lib/server-functions/builders";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { PaginationControls } from "./PaginationControls";

type Props = {
  problems: PatientProblem.EncodedT[];
  pagination: Pagination;
  onPageChange: (offset: number) => void;
  loading?: boolean;
};

const clinicalStatusVariant = (status: string) => {
  switch (status) {
    case "active":
      return "destructive" as const;
    case "remission":
      return "secondary" as const;
    case "resolved":
      return "default" as const;
    default:
      return "outline" as const;
  }
};

const verificationVariant = (status: string) => {
  switch (status) {
    case "confirmed":
      return "default" as const;
    case "provisional":
      return "secondary" as const;
    case "refuted":
      return "destructive" as const;
    default:
      return "outline" as const;
  }
};

const KNOWN_STATUSES = [
  "active",
  "remission",
  "resolved",
  "confirmed",
  "provisional",
  "refuted",
] as const;

type KnownStatus = (typeof KNOWN_STATUSES)[number];

const isKnownStatus = (status: string): status is KnownStatus =>
  (KNOWN_STATUSES as readonly string[]).includes(status);

function ProblemRow({ problem }: { problem: PatientProblem.EncodedT }) {
  const { t, formatDate } = useAppTranslation();
  const statusLabel = (status: string) =>
    isKnownStatus(status)
      ? t(`patientsUi.problems.status.${status}`)
      : status.charAt(0).toUpperCase() + status.slice(1);

  return (
    <div className="border rounded-lg p-4">
      <div className="flex justify-between items-start mb-2">
        <div className="space-y-1">
          <p className="text-sm font-medium">{problem.problem_label}</p>
          <p className="text-xs text-muted-foreground">
            {problem.problem_code_system.toUpperCase()}: {problem.problem_code}
          </p>
        </div>
        <div className="flex gap-2">
          <Badge variant={clinicalStatusVariant(problem.clinical_status)}>
            {statusLabel(problem.clinical_status)}
          </Badge>
          {problem.verification_status !== "confirmed" && (
            <Badge variant={verificationVariant(problem.verification_status)}>
              {statusLabel(problem.verification_status)}
            </Badge>
          )}
        </div>
      </div>
      <div className="flex gap-4 text-xs text-muted-foreground">
        {problem.onset_date && (
          <span>
            {t("patientsUi.problems.onset", {
              date: formatDate(problem.onset_date, "MMM dd, yyyy"),
            })}
          </span>
        )}
        {problem.end_date && (
          <span>
            {t("patientsUi.problems.resolved", {
              date: formatDate(problem.end_date, "MMM dd, yyyy"),
            })}
          </span>
        )}
        {problem.severity_score != null && (
          <span>
            {t("patientsUi.problems.severity", {
              score: problem.severity_score,
            })}
          </span>
        )}
      </div>
    </div>
  );
}

export function PatientProblemsList({
  problems,
  pagination,
  onPageChange,
  loading,
}: Props) {
  const { t } = useAppTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("patientsUi.problems.title")}</CardTitle>
        <CardDescription>{t("patientsUi.problems.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {problems.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            {t("patientsUi.problems.empty")}
          </div>
        ) : (
          <div className="space-y-3">
            {problems.map((problem) => (
              <ProblemRow key={problem.id} problem={problem} />
            ))}
            {pagination.total > 0 && (
              <PaginationControls
                pagination={pagination}
                onPageChange={onPageChange}
                loading={loading}
              />
            )}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
