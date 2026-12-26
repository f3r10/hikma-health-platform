import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { currentUserHasRole } from "@/lib/server-functions/users";
import {
  getSyncAuditAccounts,
  getSyncEvents,
} from "@/lib/server-functions/sync-audit";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const ALL_ACCOUNTS = "all";

type Search = { page: number; userId?: string };

export const Route = createFileRoute("/app/audit/sync-attempts")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  validateSearch: (search: Record<string, unknown>): Search => {
    const page = Number(search.page);
    return {
      page: Number.isInteger(page) && page >= 1 ? page : 1,
      userId:
        typeof search.userId === "string" && search.userId.length > 0
          ? search.userId
          : undefined,
    };
  },
  loaderDeps: ({ search }) => search,
  loader: async ({ deps }) => {
    const isSuperAdmin = await currentUserHasRole({
      data: { role: "super_admin" },
    });
    if (!isSuperAdmin) {
      return { isSuperAdmin, accounts: [], events: [], hasNextPage: false };
    }

    const [accounts, page] = await Promise.all([
      getSyncAuditAccounts(),
      getSyncEvents({ data: deps }),
    ]);
    return { isSuperAdmin, accounts, ...page };
  },
});

const formatDuration = (startedAt: number, finishedAt: number | null) =>
  finishedAt === null ? "—" : `${((finishedAt - startedAt) / 1000).toFixed(1)}s`;

const OUTCOME_KEY: Record<string, string> = {
  completed: "audit.outcome.completed",
  failed: "audit.outcome.failed",
  started: "audit.outcome.started",
};

const OUTCOME_VARIANT: Record<string, "default" | "secondary" | "destructive"> =
  { completed: "default", started: "secondary", failed: "destructive" };

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const { isSuperAdmin, accounts, events, hasNextPage } =
    Route.useLoaderData();
  const { page, userId } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  if (!isSuperAdmin) {
    return (
      <div className="container py-6">
        <h1 className="text-2xl font-bold mb-6">{t("audit.title")}</h1>
        <p className="text-muted-foreground">{t("audit.forbidden")}</p>
      </div>
    );
  }

  return (
    <div className="container py-6 space-y-4">
      <h1 className="text-2xl font-bold">{t("audit.title")}</h1>

      <div className="max-w-md">
        <Select
          value={userId ?? ALL_ACCOUNTS}
          onValueChange={(value) =>
            navigate({
              search: {
                page: 1,
                userId: value === ALL_ACCOUNTS ? undefined : value,
              },
            })
          }
        >
          <SelectTrigger>
            <SelectValue placeholder={t("audit.allAccounts")} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={ALL_ACCOUNTS}>{t("audit.allAccounts")}</SelectItem>
            {accounts.map((account) => (
              <SelectItem key={account.id} value={account.id}>
                {account.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>

      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>{t("audit.columns.started")}</TableHead>
            <TableHead>{t("audit.columns.account")}</TableHead>
            <TableHead>{t("audit.columns.type")}</TableHead>
            <TableHead>{t("audit.columns.outcome")}</TableHead>
            <TableHead>{t("audit.columns.duration")}</TableHead>
            <TableHead className="text-right">{t("audit.columns.received")}</TableHead>
            <TableHead className="text-right">{t("audit.columns.sent")}</TableHead>
            <TableHead>{t("audit.columns.device")}</TableHead>
            <TableHead>{t("audit.columns.ip")}</TableHead>
            <TableHead>{t("audit.columns.error")}</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {events.length === 0 ? (
            <TableRow>
              <TableCell colSpan={10} className="text-center py-6">
                {t("audit.empty")}
              </TableCell>
            </TableRow>
          ) : (
            events.map((event) => (
              <TableRow key={event.id}>
                <TableCell className="whitespace-nowrap">
                  {formatDate(event.startedAt, "Pp")}
                </TableCell>
                <TableCell>
                  {event.userName ?? t("audit.unknownUser")}
                  {event.userEmail && (
                    <div className="text-xs text-muted-foreground">
                      {event.userEmail}
                    </div>
                  )}
                </TableCell>
                <TableCell>
                  {event.kind === "manual_sync"
                    ? t("audit.manualSync")
                    : t("audit.sync")}
                </TableCell>
                <TableCell>
                  <Badge variant={OUTCOME_VARIANT[event.outcome]}>
                    {OUTCOME_KEY[event.outcome]
                      ? t(OUTCOME_KEY[event.outcome])
                      : event.outcome}
                  </Badge>
                </TableCell>
                <TableCell>
                  {formatDuration(event.startedAt, event.finishedAt)}
                </TableCell>
                <TableCell className="text-right">
                  {event.recordsReceived}
                </TableCell>
                <TableCell className="text-right">
                  {event.recordsSent}
                  {event.recordsRejected > 0 && (
                    <div className="text-xs text-destructive">
                      {t("audit.rejected", { count: event.recordsRejected })}
                    </div>
                  )}
                </TableCell>
                <TableCell>{event.peerType}</TableCell>
                <TableCell>{event.ipAddress ?? "—"}</TableCell>
                <TableCell
                  className="max-w-xs truncate"
                  title={event.error ?? ""}
                >
                  {event.error ?? "—"}
                </TableCell>
              </TableRow>
            ))
          )}
        </TableBody>
      </Table>

      <div className="flex items-center justify-end gap-2">
        <span className="text-sm text-muted-foreground">
          {t("audit.page", { page })}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => navigate({ search: { page: page - 1, userId } })}
        >
          {t("common.buttons.previous")}
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={!hasNextPage}
          onClick={() => navigate({ search: { page: page + 1, userId } })}
        >
          {t("common.buttons.next")}
        </Button>
      </div>
    </div>
  );
}
