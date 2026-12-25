import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { SelectInput } from "@/components/select-input";
import { StorageSettingsSection } from "@/components/settings/storage-settings-section";
import { getStorageSettings } from "@/lib/server-functions/storage-settings";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { getCurrentUser } from "@/lib/server-functions/auth";
import { permissionsMiddleware, superAdminMiddleware } from "@/middleware/auth";
import AppConfig from "@/models/app-config";
import ServerVariable from "@/models/server_variable";
import User from "@/models/user";
import { createFileRoute, Link, useRouter } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { createServerFn } from "@tanstack/react-start";
import { useState } from "react";
import { toast } from "sonner";
import { z } from "zod";
import {
  getReportingStatus as fetchReportingStatus,
  registerWithReportingService,
  submitReportDetails,
  unregisterFromReportingService,
} from "@/action/register.reporter";
import { logAdminAudit } from "@/lib/server-functions/audit";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const saveConfiguration = createServerFn({ method: "POST" })
  .validator(
    (data: {
      // TODO: set this to the type of a namespace from the AppConfig module
      namespace: string;
      key: string;
      displayName: string | null;
      value: string | null | boolean | number;
      dataType: AppConfig.DataTypeT;
      updatedBy: string;
    }) => data,
  )
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    if (!context.userId || context.role !== User.ROLES.SUPER_ADMIN) {
      return Promise.reject({
        message: "Unauthorized: Isufficient permissions",
        source: "saveConfiguration",
      });
    }
    const { namespace, key, displayName, value, dataType, updatedBy } = data;
    const saved = await AppConfig.API.set(
      namespace,
      key,
      displayName,
      value,
      dataType,
      updatedBy,
    );
    // Key names only: configuration values are not reviewed for secrets.
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "app_config",
      rowId: `${namespace}/${key}`,
      changes: { fields: ["value"] },
      metadata: { namespace, key },
    });
    return saved;
  });

const getReportingStatus = createServerFn({ method: "GET" })
  .middleware([superAdminMiddleware])
  .handler(async () => fetchReportingStatus());

const subscribeReporting = createServerFn({ method: "POST" })
  .middleware([superAdminMiddleware])
  .validator(z.object({ organization_name: z.string().trim().min(1).max(120) }))
  .handler(async ({ data, context }) => {
    const result = await registerWithReportingService(data.organization_name);
    await logAdminAudit(context.userId, {
      actionType: "CREATE",
      tableName: "reporting_registration",
      rowId: "reporting-service",
      changes: { organization_name: data.organization_name },
      metadata: { details_submitted: result.detailsSubmitted },
    });
    return result;
  });

const unsubscribeFromReporting = createServerFn({ method: "POST" })
  .middleware([superAdminMiddleware])
  .handler(async ({ context }) => {
    const result = await unregisterFromReportingService();
    await logAdminAudit(context.userId, {
      actionType: "PERMANENT_DELETE",
      tableName: "reporting_registration",
      rowId: "reporting-service",
      changes: {},
    });
    return result;
  });

const retryReportDetails = createServerFn({ method: "POST" })
  .middleware([superAdminMiddleware])
  .handler(async ({ context }) => {
    const result = await submitReportDetails();
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "reporting_registration",
      rowId: "reporting-service",
      changes: { fields: ["report_details"] },
    });
    return result;
  });

const getAllConfigurations = createServerFn({ method: "GET" })
  .middleware([permissionsMiddleware])
  .handler(async ({ context }) => {
    if (!context.userId || context.role !== User.ROLES.SUPER_ADMIN) {
      return Promise.reject({
        message: "Unauthorized: Isufficient permissions",
        source: "getAllConfigurations",
      });
    }
    return await AppConfig.API.getAll();
  });

const getServerVariable = createServerFn({ method: "GET" })
  .validator((data: { key: string }) => data)
  .middleware([superAdminMiddleware])
  .handler(async ({ data }) => {
    return await ServerVariable.get(data.key);
  });

const upsertServerVariable = createServerFn({ method: "POST" })
  .validator(
    (data: {
      key: string;
      value_type: string;
      description?: string | null;
      value_data?: Uint8Array | null;
      value_hash?: string | null;
    }) => data,
  )
  .middleware([superAdminMiddleware])
  .handler(async ({ data, context }) => {
    const saved = await ServerVariable.update(data);
    // Key name only: server variables hold credentials.
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "server_variables",
      rowId: data.key,
      changes: { fields: ["value_data"] },
    });
    return saved;
  });

export const Route = createFileRoute("/app/settings/configurations/")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async ({ params }) => {
    const [
      config,
      anthropicKeyVar,
      openaiKeyVar,
      geminiKeyVar,
      aiUrlVariable,
      aiProxyKeyVar,
      storage,
      reportingStatus,
    ] = await Promise.all([
      getAllConfigurations(),
      getServerVariable({
        data: { key: ServerVariable.Keys.ANTHROPIC_API_KEY },
      }),
      getServerVariable({
        data: { key: ServerVariable.Keys.OPENAI_API_KEY },
      }),
      getServerVariable({
        data: { key: ServerVariable.Keys.GEMINI_API_KEY },
      }),
      getServerVariable({
        data: { key: ServerVariable.Keys.AI_DATA_ANALYSIS_URL },
      }),
      getServerVariable({
        data: { key: ServerVariable.Keys.AI_PROXY_SERVICE_API_KEY },
      }),
      getStorageSettings(),
      getReportingStatus(),
    ]);
    const toBytes = (data: unknown): Uint8Array | null => {
      if (data == null) return null;
      if (data instanceof Uint8Array) return data;
      if (data instanceof ArrayBuffer) return new Uint8Array(data);
      // Serialized Uint8Array comes back as a plain object like { 0: 72, 1: 101, ... }
      if (typeof data === "object")
        return new Uint8Array(Object.values(data as Record<string, number>));
      return null;
    };

    const aiServiceUrl = aiUrlVariable?.value_data
      ? new TextDecoder().decode(
          toBytes(aiUrlVariable.value_data) ?? new Uint8Array(),
        )
      : "";
    const hasValue = (v: { value_data: unknown } | null | undefined) => {
      if (v?.value_data == null) return false;
      const bytes = toBytes(v.value_data);
      return bytes != null && bytes.length > 0;
    };

    return {
      config,
      anthropicKeyIsSet: hasValue(anthropicKeyVar),
      openaiKeyIsSet: hasValue(openaiKeyVar),
      geminiKeyIsSet: hasValue(geminiKeyVar),
      aiProxyKeyIsSet: hasValue(aiProxyKeyVar),
      aiServiceUrl,
      storage,
      reportingStatus,
      currentUser: await getCurrentUser(),
    };
  },
});

function RouteComponent() {
  const { t } = useAppTranslation();
  const {
    config,
    anthropicKeyIsSet,
    openaiKeyIsSet,
    geminiKeyIsSet,
    aiProxyKeyIsSet,
    aiServiceUrl,
    storage,
    reportingStatus,
    currentUser,
  } = Route.useLoaderData();
  const router = useRouter();
  const [isUpdatingReporting, setIsUpdatingReporting] = useState(false);
  const [openDialog, setOpenDialog] = useState<{
    title: string;
    description: string;
    onConfirm: <T1 extends string>(arg1: T1) => void;
    confirmationText?: string;
    userInputText?: string;
  } | null>(null);

  const [organizationName, setOrganizationName] = useState(
    AppConfig.Utils.getValue<string>(
      config,
      AppConfig.Namespaces.ORGANIZATION,
      "organization-name",
    ) || "",
  );

  const isMobilePermissionsOverridden =
    AppConfig.Utils.getValue<boolean>(
      config,
      AppConfig.Namespaces.AUTH,
      "disable-mobile-permissions-checking",
    ) || false;

  const operationMode =
    AppConfig.Utils.getValue<string>(
      config,
      AppConfig.Namespaces.SYSTEM,
      "operation_mode",
    ) || "user_choice";

  const isScreenCaptureAllowed =
    AppConfig.Utils.getValue<boolean>(
      config,
      AppConfig.Namespaces.SYSTEM,
      "allow-mobile-screen-capture",
    ) || false;

  const [anthropicApiKey, setAnthropicApiKey] = useState("");
  const [openaiApiKey, setOpenaiApiKey] = useState("");
  const [geminiApiKey, setGeminiApiKey] = useState("");
  const [aiProxyApiKey, setAiProxyApiKey] = useState("");
  const [aiUrl, setAiUrl] = useState(aiServiceUrl);

  const handleSaveAiSettings = () => {
    if (!currentUser) return;
    const encoder = new TextEncoder();
    const promises: Promise<unknown>[] = [];

    if (anthropicApiKey) {
      promises.push(
        upsertServerVariable({
          data: {
            key: ServerVariable.Keys.ANTHROPIC_API_KEY,
            value_type: "secret",
            description: "Anthropic API key",
            value_data: encoder.encode(anthropicApiKey),
          },
        }),
      );
    }

    if (openaiApiKey) {
      promises.push(
        upsertServerVariable({
          data: {
            key: ServerVariable.Keys.OPENAI_API_KEY,
            value_type: "secret",
            description: "OpenAI API key",
            value_data: encoder.encode(openaiApiKey),
          },
        }),
      );
    }

    if (geminiApiKey) {
      promises.push(
        upsertServerVariable({
          data: {
            key: ServerVariable.Keys.GEMINI_API_KEY,
            value_type: "secret",
            description: "Google Gemini API key",
            value_data: encoder.encode(geminiApiKey),
          },
        }),
      );
    }

    if (aiProxyApiKey) {
      promises.push(
        upsertServerVariable({
          data: {
            key: ServerVariable.Keys.AI_PROXY_SERVICE_API_KEY,
            value_type: "secret",
            description: "AI proxy service API key",
            value_data: encoder.encode(aiProxyApiKey),
          },
        }),
      );
    }

    if (aiUrl !== aiServiceUrl) {
      promises.push(
        upsertServerVariable({
          data: {
            key: ServerVariable.Keys.AI_DATA_ANALYSIS_URL,
            value_type: "url",
            description: "URL for AI data analysis and reporting service",
            value_data: encoder.encode(aiUrl),
          },
        }),
      );
    }

    if (promises.length === 0) return;

    Promise.all(promises)
      .then(() => {
        toast.success(t("settings.configurations.aiSaved"));
        setAnthropicApiKey("");
        setOpenaiApiKey("");
        setGeminiApiKey("");
        setAiProxyApiKey("");
      })
      .catch((error) => {
        toast.error(
          t("settings.configurations.aiSaveFailed", { message: error.message }),
        );
      })
      .finally(() => {
        router.invalidate({ sync: true });
      });
  };

  const handleOperationModeChange = (value: string | null) => {
    if (!currentUser || !value) return;

    saveConfiguration({
      data: {
        namespace: AppConfig.Namespaces.SYSTEM,
        key: "operation_mode",
        displayName: "Mobile App Operation Mode",
        value,
        dataType: "string",
        updatedBy: currentUser.id,
      },
    })
      .then(() => {
        toast.success(t("settings.configurations.operationModeUpdated"));
      })
      .catch((error) => {
        toast.error(
          t("settings.configurations.operationModeFailed", {
            message: error.message,
          }),
        );
      })
      .finally(() => {
        router.invalidate({ sync: true });
      });
  };

  const handleToggleScreenCapture = (checked: boolean) => {
    if (!currentUser) return;

    saveConfiguration({
      data: {
        namespace: AppConfig.Namespaces.SYSTEM,
        key: "allow-mobile-screen-capture",
        displayName: "Allow Mobile Screenshots & Screen Recording",
        value: checked,
        dataType: "boolean",
        updatedBy: currentUser.id,
      },
    })
      .then(() => {
        toast.success(
          checked
            ? t("settings.configurations.screenCaptureAllowed")
            : t("settings.configurations.screenCaptureBlocked"),
        );
      })
      .catch((error) => {
        toast.error(
          t("settings.configurations.screenCaptureFailed", {
            message: error.message,
          }),
        );
      })
      .finally(() => {
        router.invalidate({ sync: true });
      });
  };

  const handleSaveOrganizationName = () => {
    // TODO: send to sign in page if there is no user
    if (!currentUser) return;

    saveConfiguration({
      data: {
        namespace: AppConfig.Namespaces.ORGANIZATION,
        key: "organization-name",
        displayName: "Organization Name",
        value: organizationName,
        dataType: "string",
        updatedBy: currentUser.id,
      },
    })
      .then(() => {
        toast.success(t("settings.configurations.organizationSaved"));
      })
      .catch((error) => {
        toast.error(
          t("settings.configurations.organizationSaveFailed", {
            message: error.message,
          }),
        );
      })
      .finally(() => {
        router.invalidate({ sync: true });
      });
  };

  const handleToggleOverrideMobilePermissions = (checked: boolean) => {
    // If it is currently enabled, just disable without confirmation
    if (!currentUser) return;
    if (checked === false) {
      return saveConfiguration({
        data: {
          namespace: AppConfig.Namespaces.AUTH,
          key: "disable-mobile-permissions-checking",
          displayName: "Override Mobile Permissions",
          value: checked,
          dataType: "boolean",
          updatedBy: currentUser.id,
        },
      })
        .then(() => {
          toast.success(t("settings.configurations.overrideDisabled"));
        })
        .catch((error) => {
          toast.error(
            t("settings.configurations.overrideDisableFailed", {
              message: error.message,
            }),
          );
        })
        .finally(() => {
          router.invalidate({ sync: true });
        });
    }

    // Confirm before toggling, ask user if they are sure and ask them to type "confirm"
    const confirmation = t("settings.configurations.overrideConfirmation");
    setOpenDialog({
      title: t("settings.configurations.overrideTitle"),
      description: `
      ${t("settings.configurations.overrideQuestion")}

      ${t("settings.configurations.overrideType", { phrase: confirmation })}`,
      confirmationText: confirmation,
      userInputText: "",
      onConfirm: (userInputText: string) => {
        if (userInputText === confirmation) {
          saveConfiguration({
            data: {
              namespace: AppConfig.Namespaces.AUTH,
              key: "disable-mobile-permissions-checking",
              displayName: "Override Mobile Permissions",
              value: checked,
              dataType: "boolean",
              updatedBy: currentUser.id,
            },
          })
            .then(() => {
              toast.success(t("settings.configurations.overrideToggled"));
              setOpenDialog(null);
            })
            .catch((error) => {
              toast.error(
                t("settings.configurations.overrideToggleFailed", {
                  message: error.message,
                }),
              );
            })
            .finally(() => {
              router.invalidate({ sync: true });
            });
        } else {
          toast.error(t("settings.configurations.invalidConfirmation"), {
            richColors: true,
          });
        }
      },
    });
  };

  const handleSubscribeReporting = async () => {
    setIsUpdatingReporting(true);
    try {
      const result = await subscribeReporting({
        data: { organization_name: organizationName },
      });
      if (result.detailsSubmitted) {
        toast.success(t("settings.configurations.connectedPending"));
      } else {
        toast.error(
          t("settings.configurations.connectedDetailsFailed", {
            message: result.detailsError,
          }),
        );
      }
      await router.invalidate({ sync: true });
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : t("settings.configurations.enableFailed"),
      );
    } finally {
      setIsUpdatingReporting(false);
    }
  };

  const handleUnsubscribeReporting = async () => {
    setIsUpdatingReporting(true);
    try {
      await unsubscribeFromReporting();
      toast.success(t("settings.configurations.reportingDisabled"));
      await router.invalidate({ sync: true });
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : t("settings.configurations.disableFailed"),
      );
    } finally {
      setIsUpdatingReporting(false);
    }
  };

  const handleRetryReportDetails = async () => {
    setIsUpdatingReporting(true);
    try {
      await retryReportDetails();
      toast.success(t("settings.configurations.reportUrlSent"));
      await router.invalidate({ sync: true });
    } catch (e) {
      toast.error(
        e instanceof Error
          ? e.message
          : t("settings.configurations.reportUrlFailed"),
      );
    } finally {
      setIsUpdatingReporting(false);
    }
  };

  return (
    <div className="container py-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">
            {t("settings.configurations.title")}
          </h1>
          <div className="text-sm text-muted-foreground">
            {t("settings.configurations.subtitle")}
          </div>
        </div>
      </div>

      <div className="flex flex-col gap-10">
        <div className="flex flex-row gap-4 items-end">
          <Input
            label={t("settings.configurations.organizationName")}
            description={t("settings.configurations.organizationDescription")}
            defaultValue={organizationName}
            onChange={(e) => setOrganizationName(e.target.value)}
            className="lg:w-md"
          />
          <Button onClick={handleSaveOrganizationName}>
            {t("common.buttons.save")}
          </Button>
        </div>

        <div className="flex flex-row gap-14 items-end">
          <Checkbox
            label={t("settings.configurations.overrideLabel")}
            description={t("settings.configurations.overrideDescription")}
            color="destructive"
            checked={isMobilePermissionsOverridden}
            onCheckedChange={handleToggleOverrideMobilePermissions}
          />
        </div>

        <div className="flex flex-col gap-4 pt-4 border-t">
          <h2 className="text-lg font-semibold">
            {t("settings.configurations.mobileTitle")}
          </h2>

          <SelectInput
            label={t("settings.configurations.operationMode")}
            description={t("settings.configurations.operationModeDescription")}
            value={operationMode}
            onChange={handleOperationModeChange}
            allowDeselect={false}
            className="lg:w-md"
            data={[
              { value: "online", label: t("settings.configurations.online") },
              { value: "offline", label: t("settings.configurations.offline") },
              {
                value: "user_choice",
                label: t("settings.configurations.userChoice"),
              },
            ]}
          />

          <Checkbox
            label={t("settings.configurations.screenCapture")}
            description={t("settings.configurations.screenCaptureDescription")}
            color="destructive"
            checked={isScreenCaptureAllowed}
            onCheckedChange={handleToggleScreenCapture}
          />
        </div>

        <div className="flex flex-col gap-4 pt-4 border-t">
          <h2 className="text-lg font-semibold">
            {t("settings.configurations.layoutTitle")}
          </h2>
          <div className="text-sm text-muted-foreground">
            {t("settings.configurations.layoutDescription")}
          </div>

          <div>
            <Button asChild variant="outline">
              <Link to="/app/settings/configurations/patient-view-actions">
                {t("settings.configurations.patientViewActions")}
                <ChevronRight className="h-4 w-4" />
              </Link>
            </Button>
          </div>
        </div>

        <StorageSettingsSection
          settings={storage}
          onSaved={() => router.invalidate({ sync: true })}
        />

        <div className="flex flex-col gap-4 pt-4 border-t">
          <h2 className="text-lg font-semibold">
            {t("settings.configurations.analyticsTitle")}
          </h2>
          <div className="text-sm text-muted-foreground">
            {t("settings.configurations.analyticsDescription")}
          </div>

          <div className="text-sm">
            {t("settings.configurations.statusLabel")}{" "}
            <span className="font-medium">
              {reportingStatus.state === "registered" &&
                t("settings.configurations.status.registered")}
              {reportingStatus.state === "pending_verification" &&
                t("settings.configurations.status.pending_verification")}
              {reportingStatus.state === "unregistered" &&
                t("settings.configurations.status.unregistered")}
              {reportingStatus.state === "forbidden" &&
                t("settings.configurations.status.forbidden")}
              {reportingStatus.state === "unreachable" &&
                t("settings.configurations.status.unreachable")}
            </span>
          </div>

          <div className="flex flex-row gap-4">
            {reportingStatus.state === "unregistered" ? (
              <Button
                onClick={handleSubscribeReporting}
                disabled={isUpdatingReporting}
              >
                {t("settings.configurations.optIn")}
              </Button>
            ) : (
              <>
                {reportingStatus.state === "pending_verification" &&
                  reportingStatus.reportUrl === null && (
                    <Button
                      onClick={handleRetryReportDetails}
                      disabled={isUpdatingReporting}
                    >
                      {t("settings.configurations.sendReportUrl")}
                    </Button>
                  )}
                <Button
                  variant="outline"
                  onClick={handleUnsubscribeReporting}
                  disabled={isUpdatingReporting}
                >
                  {t("settings.configurations.unsubscribe")}
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-4 pt-4 border-t">
          <h2 className="text-lg font-semibold">
            {t("settings.configurations.aiTitle")}
          </h2>

          <div className="flex flex-row gap-4 items-end">
            <Input
              label={t("settings.configurations.serviceUrl")}
              description={t("settings.configurations.serviceUrlDescription")}
              placeholder={t("settings.configurations.serviceUrlPlaceholder")}
              value={aiUrl}
              onChange={(e) => setAiUrl(e.target.value)}
              autoComplete="one-time-code"
              className="lg:w-md"
            />
            <Input
              label={t("settings.configurations.proxyKey")}
              description={
                aiProxyKeyIsSet
                  ? t("settings.configurations.keyReplace")
                  : t("settings.configurations.proxyKeyEmpty")
              }
              type="password"
              placeholder={
                aiProxyKeyIsSet
                  ? t("settings.configurations.keyPlaceholderSet")
                  : t("settings.configurations.keyPlaceholder")
              }
              value={aiProxyApiKey}
              onChange={(e) => setAiProxyApiKey(e.target.value)}
              autoComplete="new-password"
              className="lg:w-md"
            />
          </div>

          <div className="flex flex-row gap-4 items-end">
            <Input
              label={t("settings.configurations.anthropicKey")}
              description={
                anthropicKeyIsSet
                  ? t("settings.configurations.keyReplace")
                  : t("settings.configurations.anthropicKeyEmpty")
              }
              type="password"
              placeholder={
                anthropicKeyIsSet
                  ? t("settings.configurations.keyPlaceholderSet")
                  : t("settings.configurations.keyPlaceholder")
              }
              value={anthropicApiKey}
              onChange={(e) => setAnthropicApiKey(e.target.value)}
              autoComplete="new-password"
              className="lg:w-md"
            />
          </div>

          <div className="flex flex-row gap-4 items-end">
            <Input
              label={t("settings.configurations.openaiKey")}
              description={
                openaiKeyIsSet
                  ? t("settings.configurations.keyReplace")
                  : t("settings.configurations.openaiKeyEmpty")
              }
              type="password"
              placeholder={
                openaiKeyIsSet
                  ? t("settings.configurations.keyPlaceholderSet")
                  : t("settings.configurations.keyPlaceholder")
              }
              value={openaiApiKey}
              onChange={(e) => setOpenaiApiKey(e.target.value)}
              autoComplete="new-password"
              className="lg:w-md"
            />
          </div>

          <div className="flex flex-row gap-4 items-end">
            <Input
              label={t("settings.configurations.geminiKey")}
              description={
                geminiKeyIsSet
                  ? t("settings.configurations.keyReplace")
                  : t("settings.configurations.geminiKeyEmpty")
              }
              type="password"
              placeholder={
                geminiKeyIsSet
                  ? t("settings.configurations.keyPlaceholderSet")
                  : t("settings.configurations.keyPlaceholder")
              }
              value={geminiApiKey}
              onChange={(e) => setGeminiApiKey(e.target.value)}
              autoComplete="new-password"
              className="lg:w-md"
            />
          </div>

          <div>
            <Button
              onClick={handleSaveAiSettings}
              disabled={
                !anthropicApiKey &&
                !openaiApiKey &&
                !geminiApiKey &&
                !aiProxyApiKey &&
                aiUrl === aiServiceUrl
              }
            >
              {t("common.buttons.save")}
            </Button>
          </div>
        </div>
      </div>
      <Dialog
        open={openDialog !== null}
        onOpenChange={() => setOpenDialog(null)}
      >
        {openDialog !== null && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{openDialog.title}</DialogTitle>
            </DialogHeader>

            <DialogDescription>
              {openDialog.description}
              <br />
              <br />
              <Input
                value={openDialog.userInputText}
                onChange={({ target }) =>
                  setOpenDialog({ ...openDialog, userInputText: target.value })
                }
              />
            </DialogDescription>

            <DialogFooter>
              <Button onClick={() => setOpenDialog(null)}>
                {t("common.buttons.cancel")}
              </Button>
              <Button
                onClick={() =>
                  openDialog.onConfirm(openDialog.userInputText || "")
                }
              >
                {t("common.buttons.save")}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  );
}
