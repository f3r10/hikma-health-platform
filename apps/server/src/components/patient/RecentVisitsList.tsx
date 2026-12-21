import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { ChevronDown } from "lucide-react";
import type { TFunction } from "i18next";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { formatAppDate } from "@/i18n/format-date";
import { i18n } from "@/i18n/instance";
import type { VisitWithEvents } from "@/lib/server-functions/visits";
import type Event from "@/models/event";
import type { Pagination } from "@/lib/server-functions/builders";
import { PaginationControls } from "./PaginationControls";

type Props = {
  visits: VisitWithEvents[];
  pagination: Pagination;
  onPageChange: (offset: number) => void;
  loading?: boolean;
};

/** Format a visit's check-in date for display. Returns "—" for null/missing/invalid. */
export const formatVisitDate = (
  date: Date | string | null | undefined,
  language: string | null = i18n.language,
): string => {
  if (!date) return "—";
  try {
    const d = new Date(date);
    if (isNaN(d.getTime())) return "—";
    return formatAppDate(d, "MMM dd, yyyy HH:mm", language);
  } catch {
    return "—";
  }
};

/** Summarise an event for display: prefer event_type, fall back to form_id prefix. */
export const eventSummary = (
  event: Event.EncodedT,
  translate: TFunction = i18n.t.bind(i18n),
): string =>
  event.event_type?.trim() ||
  (event.form_id
    ? translate("patientsUi.visits.formFallback", {
        id: event.form_id.slice(0, 8),
      })
    : translate("patientsUi.visits.eventFallback"));

/** Single event row inside a visit. */
export function EventRow({ event }: { event: Event.EncodedT }) {
  const { t, i18n: active } = useAppTranslation();
  return (
    <div
      className="flex items-start justify-between py-2 text-sm"
      data-testid="event-row"
    >
      <div className="space-y-0.5">
        <p className="font-medium">{eventSummary(event, t)}</p>
        <p className="text-xs text-muted-foreground">
          {formatVisitDate(event.created_at, active.language)}
        </p>
      </div>
      {/*{event.form_data.length > 0 && (
        <Badge variant="outline" className="text-xs">
          {event.form_data.length}{" "}
          {event.form_data.length === 1 ? "entry" : "entries"}
        </Badge>
      )}*/}
    </div>
  );
}

/** Single visit row — collapsible to reveal events. */
export function VisitRow({ visit }: { visit: VisitWithEvents }) {
  const { t, i18n: active } = useAppTranslation();
  const hasEvents = visit.events.length > 0;

  const header = (
    <div className="flex justify-between items-start w-full">
      <div className="space-y-1">
        <p className="text-sm font-medium">
          {formatVisitDate(
            visit.check_in_timestamp ?? visit.created_at,
            active.language,
          )}
        </p>
        <div className="flex gap-2 text-sm text-muted-foreground">
          {visit.provider_name?.trim() && (
            <span>
              {t("patientsUi.visits.provider", {
                name: visit.provider_name.trim(),
              })}
            </span>
          )}
          <span className="font-mono text-xs">{visit.id.slice(0, 8)}</span>
        </div>
      </div>
      {hasEvents && (
        <div className="flex items-center gap-1 text-sm text-muted-foreground">
          <span>
            {visit.events.length === 1
              ? t("patientsUi.visits.oneEvent")
              : t("patientsUi.visits.manyEvents", {
                  count: visit.events.length,
                })}
          </span>
          <ChevronDown className="h-4 w-4 transition-transform group-data-[state=open]:rotate-180" />
        </div>
      )}
    </div>
  );

  if (!hasEvents) {
    return <div className="border rounded-lg p-4">{header}</div>;
  }

  return (
    <Collapsible className="group border rounded-lg">
      <CollapsibleTrigger className="flex w-full p-4 text-left cursor-pointer">
        {header}
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="border-t px-4 pb-3 divide-y">
          {visit.events.map((event) => (
            <EventRow key={event.id} event={event} />
          ))}
        </div>
      </CollapsibleContent>
    </Collapsible>
  );
}

export function RecentVisitsList({
  visits,
  pagination,
  onPageChange,
  loading,
}: Props) {
  const { t } = useAppTranslation();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t("patientsUi.visits.title")}</CardTitle>
        <CardDescription>{t("patientsUi.visits.description")}</CardDescription>
      </CardHeader>
      <CardContent>
        {visits.length === 0 ? (
          <div className="text-center py-8 text-muted-foreground">
            {t("patientsUi.visits.empty")}
          </div>
        ) : (
          <div className="space-y-3">
            {visits.map((visit) => (
              <VisitRow key={visit.id} visit={visit} />
            ))}
            {/*{pagination.total > 0 && (*/}
            <PaginationControls
              pagination={pagination}
              onPageChange={onPageChange}
              loading={loading}
            />
            {/*)}*/}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
