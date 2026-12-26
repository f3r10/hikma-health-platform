import { createFileRoute, useRouter } from "@tanstack/react-router";
import Device from "@/models/device";
import { createServerFn } from "@tanstack/react-start";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { toast } from "sonner";
import { permissionsMiddleware } from "@/middleware/auth";
import { currentUserHasRole } from "@/lib/server-functions/users";
import User from "@/models/user";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { MoreHorizontal } from "lucide-react";
import { Logger } from "@hikmahealth/js-utils";
import { ConnectMobileAppCard } from "@/components/connect-mobile-app-card";
import { logAdminAudit } from "@/lib/server-functions/audit";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

// SERVER FUNCTIONS

const getAllDevices = createServerFn({ method: "GET" })
  .middleware([permissionsMiddleware])
  .handler(async ({ context }) => {
    if (context.role !== User.ROLES.SUPER_ADMIN) {
      return [];
    }
    return Device.API.getAll();
  });

const deleteDevice = createServerFn({ method: "POST" })
  .validator((d: { id: string }) => d)
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    if (context.role !== User.ROLES.SUPER_ADMIN) {
      return Promise.reject({
        message: "Unauthorized: Insufficient permissions",
        source: "deleteDevice",
      });
    }
    await Device.API.softDelete(data.id);
    await logAdminAudit(context.userId, {
      actionType: "SOFT_DELETE",
      tableName: "devices",
      rowId: data.id,
      changes: {},
    });
  });

const updateDeviceStatus = createServerFn({ method: "POST" })
  .validator((d: { id: string; status: Device.StatusT }) => d)
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    if (context.role !== User.ROLES.SUPER_ADMIN) {
      return Promise.reject({
        message: "Unauthorized: Insufficient permissions",
        source: "updateDeviceStatus",
      });
    }
    await Device.API.updateStatus(data.id, data.status);
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "devices",
      rowId: data.id,
      changes: { status: { new: data.status } },
    });
  });

const resetPinAttempts = createServerFn({ method: "POST" })
  .validator((d: { id: string }) => d)
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    if (context.role !== User.ROLES.SUPER_ADMIN) {
      return Promise.reject({
        message: "Unauthorized: Insufficient permissions",
        source: "resetPinAttempts",
      });
    }
    await Device.API.resetFailedPinAttempts(data.id);
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "devices",
      rowId: data.id,
      changes: { fields: ["failed_pin_attempts"] },
    });
  });

// ROUTE

export const Route = createFileRoute("/app/settings/devices/")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async () => {
    const isSuperAdmin = await currentUserHasRole({
      data: { role: "super_admin" },
    });
    return {
      devices: isSuperAdmin ? await getAllDevices() : [],
      isSuperAdmin,
    };
  },
});

// HELPERS

const STATUS_BADGE_VARIANT: Record<
  Device.StatusT,
  "default" | "secondary" | "outline" | "destructive"
> = {
  active: "default",
  inactive: "secondary",
  suspended: "outline",
  decommissioned: "destructive",
};

const STATUS_BADGE_CLASS: Record<Device.StatusT, string> = {
  active: "bg-green-600 hover:bg-green-700",
  inactive: "bg-gray-500 hover:bg-gray-600",
  suspended: "bg-yellow-500 hover:bg-yellow-600 text-black",
  decommissioned: "bg-red-600 hover:bg-red-700",
};

const DEVICE_TYPE_LABELS: Record<Device.DeviceTypeT, string> = {
  android: "Android",
  ios: "iOS",
  laptop: "Laptop",
  sync_hub: "Sync Hub",
  server: "Server",
  other: "Other",
};

function formatDeviceDate(
  d: string | Date | null | undefined,
  formatDate: (value: string | Date, pattern: string) => string,
): string {
  if (!d) return "—";
  return formatDate(d, "P");
}

// COMPONENT

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const { devices, isSuperAdmin } = Route.useLoaderData();
  const router = useRouter();
  const [loadingId, setLoadingId] = useState<string | null>(null);

  // The QR sits above the gate on purpose: scanning it writes a peer URL on
  // the phone and grants nothing server-side, and it used to be ungated.
  if (!isSuperAdmin) {
    return (
      <div className="container py-6">
        <h1 className="text-2xl font-bold mb-6">{t("settings.devices.title")}</h1>
        <ConnectMobileAppCard />
        <p className="text-muted-foreground">{t("settings.devices.forbidden")}</p>
      </div>
    );
  }

  const handleDelete = async (id: string) => {
    if (!window.confirm(t("settings.devices.deleteConfirm"))) return;
    setLoadingId(id);
    try {
      await deleteDevice({ data: { id } });
      router.invalidate({ sync: true });
      toast.success(t("settings.devices.deleted"));
    } catch (e) {
      Logger.error({ msg: "Failed to delete device:", e });
      toast.error(t("settings.devices.deleteFailed"));
    } finally {
      setLoadingId(null);
    }
  };

  const handleStatusChange = async (id: string, status: Device.StatusT) => {
    setLoadingId(id);
    try {
      await updateDeviceStatus({ data: { id, status } });
      router.invalidate({ sync: true });
      toast.success(
        t("settings.devices.statusChanged", {
          status: t(`settings.devices.status.${status}`, { defaultValue: status }),
        }),
      );
    } catch (e) {
      Logger.error({ msg: "Failed to update device status:", e });
      toast.error(t("settings.devices.statusFailed"));
    } finally {
      setLoadingId(null);
    }
  };

  const handleResetPinAttempts = async (id: string) => {
    setLoadingId(id);
    try {
      await resetPinAttempts({ data: { id } });
      router.invalidate({ sync: true });
      toast.success(t("settings.devices.pinReset"));
    } catch (e) {
      Logger.error({ msg: "Failed to reset PIN attempts:", e });
      toast.error(t("settings.devices.pinResetFailed"));
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <div className="container py-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">{t("settings.devices.title")}</h1>
        <Button asChild>
          <Link to="/app/settings/devices/edit/$" params={{ _splat: "new" }}>
            {t("settings.devices.registerNew")}
          </Link>
        </Button>
      </div>

      <ConnectMobileAppCard />

      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>{t("settings.devices.columns.name")}</TableHead>
              <TableHead>{t("settings.devices.columns.type")}</TableHead>
              <TableHead>{t("settings.devices.columns.status")}</TableHead>
              <TableHead>{t("settings.devices.columns.lastSeen")}</TableHead>
              <TableHead>{t("settings.devices.columns.createdAt")}</TableHead>
              <TableHead className="text-right">
                {t("settings.devices.columns.actions")}
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {devices.map((device) => {
              const status = device.status as Device.StatusT;
              const deviceType = device.device_type as Device.DeviceTypeT;
              return (
                <TableRow key={device.id}>
                  <TableCell className="font-medium">{device.name}</TableCell>
                  <TableCell>
                    {t(`settings.devices.types.${deviceType}`, {
                      defaultValue: DEVICE_TYPE_LABELS[deviceType] ?? deviceType,
                    })}
                  </TableCell>
                  <TableCell>
                    <Badge className={STATUS_BADGE_CLASS[status] ?? ""}>
                      {t(`settings.devices.status.${status}`, {
                        defaultValue: status,
                      })}
                    </Badge>
                  </TableCell>
                  <TableCell>
                    {formatDeviceDate(device.last_seen_at, formatDate)}
                  </TableCell>
                  <TableCell>
                    {formatDeviceDate(device.created_at, formatDate)}
                  </TableCell>
                  <TableCell className="text-right">
                    <DropdownMenu>
                      <DropdownMenuTrigger asChild>
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={loadingId === device.id}
                        >
                          <MoreHorizontal className="h-4 w-4" />
                        </Button>
                      </DropdownMenuTrigger>
                      <DropdownMenuContent align="end">
                        <DropdownMenuItem asChild>
                          <Link
                            to="/app/settings/devices/edit/$"
                            params={{ _splat: device.id }}
                          >
                            {t("common.buttons.edit")}
                          </Link>
                        </DropdownMenuItem>

                        <DropdownMenuSeparator />

                        {status !== Device.STATUS.ACTIVE && (
                          <DropdownMenuItem
                            onClick={() =>
                              handleStatusChange(
                                device.id,
                                Device.STATUS.ACTIVE,
                              )
                            }
                          >
                            {t("settings.devices.activate")}
                          </DropdownMenuItem>
                        )}
                        {status !== Device.STATUS.INACTIVE && (
                          <DropdownMenuItem
                            onClick={() =>
                              handleStatusChange(
                                device.id,
                                Device.STATUS.INACTIVE,
                              )
                            }
                          >
                            {t("settings.devices.deactivate")}
                          </DropdownMenuItem>
                        )}
                        {status !== Device.STATUS.SUSPENDED && (
                          <DropdownMenuItem
                            onClick={() =>
                              handleStatusChange(
                                device.id,
                                Device.STATUS.SUSPENDED,
                              )
                            }
                          >
                            {t("settings.devices.suspend")}
                          </DropdownMenuItem>
                        )}
                        {status !== Device.STATUS.DECOMMISSIONED && (
                          <DropdownMenuItem
                            onClick={() =>
                              handleStatusChange(
                                device.id,
                                Device.STATUS.DECOMMISSIONED,
                              )
                            }
                          >
                            {t("settings.devices.decommission")}
                          </DropdownMenuItem>
                        )}

                        {device.failed_pin_attempts > 0 && (
                          <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                              onClick={() => handleResetPinAttempts(device.id)}
                            >
                              {t("settings.devices.resetPin", {
                                count: device.failed_pin_attempts,
                              })}
                            </DropdownMenuItem>
                          </>
                        )}

                        <DropdownMenuSeparator />
                        <DropdownMenuItem
                          className="text-red-600"
                          onClick={() => handleDelete(device.id)}
                        >
                          {t("common.buttons.delete")}
                        </DropdownMenuItem>
                      </DropdownMenuContent>
                    </DropdownMenu>
                  </TableCell>
                </TableRow>
              );
            })}
            {devices.length === 0 && (
              <TableRow>
                <TableCell colSpan={6} className="text-center py-4">
                  {t("settings.devices.empty")}
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
