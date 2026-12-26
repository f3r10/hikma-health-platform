import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import Report from "@/models/report";
import ServerVariable from "@/models/server_variable";
import { superAdminMiddleware } from "@/middleware/auth";
import { truncate } from "es-toolkit/compat";
import { AlertTriangleIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const getAllReports = createServerFn({ method: "GET" })
  .middleware([superAdminMiddleware])
  .handler(async () => {
    return await Report.API.getAll();
  });

const checkAiConfig = createServerFn({ method: "GET" })
  .middleware([superAdminMiddleware])
  .handler(async () => {
    const [url, proxyKey] = await Promise.all([
      ServerVariable.getAsString(ServerVariable.Keys.AI_DATA_ANALYSIS_URL),
      ServerVariable.getAsString(ServerVariable.Keys.AI_PROXY_SERVICE_API_KEY),
    ]);
    return {
      hasUrl: !!url,
      hasProxyKey: !!proxyKey,
    };
  });

export const Route = createFileRoute("/app/reports/")({
  component: RouteComponent,
  loader: async ({ context: { aiConfig, reports } }) => {
    return { reports, aiConfig };
  },
  beforeLoad: async () => {
    await requireAdminRoute();
    const [reports, aiConfig] = await Promise.all([
      getAllReports(),
      checkAiConfig().catch(() => ({ hasUrl: false, hasProxyKey: false })),
    ]);
    return { reports, aiConfig };
  },
});

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const { reports, aiConfig } = Route.useLoaderData();
  const navigate = useNavigate();
  const aiConfigured = aiConfig.hasUrl && aiConfig.hasProxyKey;

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold">{t("reports.index.title")}</h1>
        <Link to="/app/reports/$id/edit" params={{ id: "new" }}>
          <Button disabled={!aiConfigured}>{t("reports.index.create")}</Button>
        </Link>
      </div>

      <Alert className=" border-amber-200 bg-amber-50 text-amber-900 dark:border-amber-900 dark:bg-amber-950 dark:text-amber-50">
        <AlertTriangleIcon />
        <AlertTitle>{t("reports.index.underDevelopment")}</AlertTitle>
        <AlertDescription>
          {t("reports.index.underDevelopmentBody")}
        </AlertDescription>
      </Alert>

      {!aiConfigured && (
        <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800 space-y-1">
          <p className="font-medium">{t("reports.index.aiNotConfigured")}</p>
          <p>
            {t("reports.index.aiSetThe")}{" "}
            {!aiConfig.hasUrl && t("reports.index.aiServiceUrl")}
            {!aiConfig.hasUrl &&
              !aiConfig.hasProxyKey &&
              ` ${t("reports.index.aiAnd")} `}
            {!aiConfig.hasProxyKey && t("reports.index.aiProxyKey")}{" "}
            {t("reports.index.aiInThe")}{" "}
            <Link
              to="/app/settings/configurations"
              className="underline font-medium"
            >
              {t("reports.index.configurationsPage")}
            </Link>
            .
          </p>
        </div>
      )}

      <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800">
        <p className="font-medium">{t("reports.index.verifyTitle")}</p>
        <p>{t("reports.index.verifyBody")}</p>
      </div>

      {reports.length === 0 ? (
        <div className="rounded-lg border border-zinc-200 bg-zinc-50 p-6 text-sm text-zinc-600">
          <p>{t("reports.index.empty")}</p>
        </div>
      ) : (
        <div className="rounded-md border overflow-hidden">
          <Table className="overflow-scroll">
            <TableHeader>
              <TableRow>
                <TableHead className="px-6">{t("reports.index.name")}</TableHead>
                <TableHead className="px-6">{t("reports.index.description")}</TableHead>
                <TableHead className="px-6">{t("reports.index.updated")}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {reports.map((report) => (
                <TableRow
                  key={report.id}
                  className="hover:bg-gray-100 cursor-pointer"
                  onClick={() =>
                    navigate({
                      to: "/app/reports/$id",
                      params: { id: report.id },
                    })
                  }
                >
                  <TableCell className="px-6">{report.name}</TableCell>
                  <TableCell className="px-6 text-zinc-500 whitespace-pre">
                    {truncate(report.description || "—", { length: 256 })}
                  </TableCell>
                  <TableCell className="px-6 text-zinc-500">
                    {formatDate(report.updated_at, "P")}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
