import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { createServerFn } from "@tanstack/react-start";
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
import { getCurrentUserId } from "@/lib/server-functions/auth";
import { getAllClinics } from "@/lib/server-functions/clinics";
import { Result } from "@/lib/result";
import {
  currentUserHasRole,
  getUserById,
  getUserClinicPermissions,
} from "@/lib/server-functions/users";
import {
  createFileRoute,
  Link,
  redirect,
  useRouter,
} from "@tanstack/react-router";
import { useState } from "react";
import UserClinicPermissions from "@/models/user-clinic-permissions";
import { toast } from "sonner";
import { permissionsMiddleware } from "@/middleware/auth";
import User from "@/models/user";
import { Logger } from "@hikmahealth/js-utils";
import { logAdminAudit } from "@/lib/server-functions/audit";
import db from "@/db";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { PRAS_PROFILES } from "@/lib/pras/catalog";
import { applyPrasProfile, permissionChanges } from "@/lib/pras/seed";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const addClinicPermissions = createServerFn({ method: "POST" })
  .validator(
    (data: { userId: string; clinicId: string; currentUserId: string }) => data,
  )
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    const { userId, clinicId, currentUserId } = data;
    if (context.role !== User.ROLES.SUPER_ADMIN) {
      throw new Error("Unauthorized");
    }
    const existing = await UserClinicPermissions.API.getByUserAndClinic(
      userId,
      clinicId,
    );
    const newPermission = {
      user_id: userId,
      clinic_id: clinicId,
      can_register_patients: false,
      can_view_history: false,
      can_edit_records: false,
      can_delete_records: false,
      is_clinic_admin: false,
      can_edit_other_provider_event: false,
      can_download_patient_reports: false,
      can_prescribe_medications: false,
      can_dispense_medications: false,
      can_delete_patient_visits: false,
      can_delete_patient_records: false,
    };

    const saved = await UserClinicPermissions.API.upsert(
      newPermission,
      currentUserId,
    );
    // An existing row is reset to no permissions; record each flag it loses.
    const revoked = existing
      ? Object.fromEntries(
          Object.entries(newPermission)
            .filter(
              ([flag, value]) =>
                typeof value === "boolean" &&
                existing[flag as keyof typeof existing] === true,
            )
            .map(([flag]) => [flag, { old: true, new: false }]),
        )
      : {};
    await logAdminAudit(context.userId, {
      actionType: existing ? "UPDATE" : "CREATE",
      tableName: "user_clinic_permissions",
      rowId: `${userId}:${clinicId}`,
      changes: revoked,
      metadata: { user_id: userId, clinic_id: clinicId },
    });
    return saved;
  });

const togglePermission = createServerFn({ method: "POST" })
  .validator(
    (data: {
      userId: string;
      clinicId: string;
      permission: UserClinicPermissions.UserPermissionsT;
      value: boolean;
      currentUserId: string;
    }) => data,
  )
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    const { userId, clinicId, permission, value, currentUserId } = data;

    if (context.role !== User.ROLES.SUPER_ADMIN) {
      throw new Error("Unauthorized");
    }

    const existingPermissions =
      await UserClinicPermissions.API.getByUserAndClinic(userId, clinicId);
    if (!existingPermissions) {
      throw new Error("User permissions not found for this clinic");
    }

    const updatedPermission = {
      ...existingPermissions,
      [permission]: value,
    };

    const saved = await UserClinicPermissions.API.upsert(
      updatedPermission,
      currentUserId,
    );
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "user_clinic_permissions",
      rowId: `${userId}:${clinicId}`,
      changes: {
        [permission]: { old: existingPermissions[permission], new: value },
      },
      metadata: { user_id: userId, clinic_id: clinicId },
    });
    return saved;
  });

const applyPrasProfileToUser = createServerFn({ method: "POST" })
  .validator(
    (data: { userId: string; clinicId: string; profileId: string }) => data,
  )
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    const { userId, clinicId, profileId } = data;
    if (context.role !== User.ROLES.SUPER_ADMIN || !context.userId) {
      throw new Error("Unauthorized");
    }

    const result = await applyPrasProfile(db, {
      userId,
      clinicId,
      profileId,
      actorId: context.userId,
    });
    await logAdminAudit(context.userId, {
      actionType: result.created ? "CREATE" : "UPDATE",
      tableName: "user_clinic_permissions",
      rowId: `${userId}:${clinicId}`,
      changes: permissionChanges(result.previous, result.permissions),
      metadata: {
        user_id: userId,
        clinic_id: clinicId,
        pras_profile: result.profileId,
      },
    });
    return result;
  });

export const Route = createFileRoute("/app/users/manage-permissions/$")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async ({ params }) => {
    const isSuperAdmin = await currentUserHasRole({
      data: { role: "super_admin" },
    });

    if (!isSuperAdmin) {
      throw redirect({
        to: "/app",
        from: "/app/users/manage-permissions/$",
        state: {},
        replace: true,
      });
    }

    const userId = params._splat;
    if (!userId) {
      throw redirect({
        to: "/app/users",
        from: "/app/users/manage-permissions/$",
        state: {},
        replace: true,
      });
    }

    const user = await getUserById({ data: { id: userId } });
    if (!user) {
      throw redirect({
        to: "/app/users",
        from: "/app/users/manage-permissions/$",
        state: {},
        replace: true,
      });
    }

    const userClinicPermissions = await getUserClinicPermissions({
      data: { userId },
    });

    return {
      user,
      userClinicPermissions,
      clinics: Result.getOrElse(await getAllClinics(), []),
      currentUserId: await getCurrentUserId(),
      isSuperAdmin,
    };
  },
});

function RouteComponent() {
  const { t } = useAppTranslation();
  const router = useRouter();
  const { user, userClinicPermissions, clinics, currentUserId } =
    Route.useLoaderData();
  const [permissions, setPermissions] = useState<
    UserClinicPermissions.EncodedT[]
  >(userClinicPermissions || []);
  const [selectedClinicId, setSelectedClinicId] = useState<string>("");
  const [isAddingClinic, setIsAddingClinic] = useState(false);
  const [updatingPermission, setUpdatingPermission] = useState<string | null>(
    null,
  );
  const [profileClinicId, setProfileClinicId] = useState("");
  const [profileId, setProfileId] = useState("");
  const [isApplyingProfile, setIsApplyingProfile] = useState(false);

  const handlePermissionChange = async (
    clinicId: string,
    permission: UserClinicPermissions.UserPermissionsT,
    checked: boolean,
  ) => {
    const permissionKey = `${clinicId}-${permission}`;
    setUpdatingPermission(permissionKey);

    try {
      await togglePermission({
        data: {
          userId: user.id,
          clinicId,
          permission,
          value: checked,
          currentUserId: currentUserId || "",
        },
      });

      setPermissions((prev) =>
        prev.map((perm) =>
          perm.clinic_id === clinicId
            ? { ...perm, [permission]: checked }
            : perm,
        ),
      );

      toast.success(t("users.permissionsPage.updated"));
      router.invalidate({ sync: true });
    } catch (error) {
      Logger.error({ msg: "Failed to update permission:", error });
      toast.error(t("users.permissionsPage.updateFailed"));
    } finally {
      setUpdatingPermission(null);
    }
  };

  const handleAddClinic = async () => {
    if (!selectedClinicId) return;

    const existingPermission = permissions.find(
      (p) => p.clinic_id === selectedClinicId,
    );
    if (existingPermission) return;

    setIsAddingClinic(true);

    try {
      await addClinicPermissions({
        data: {
          userId: user.id,
          clinicId: selectedClinicId,
          currentUserId: currentUserId || "",
        },
      });

      const newPermission: UserClinicPermissions.EncodedT = {
        user_id: user.id,
        clinic_id: selectedClinicId,
        can_register_patients: false,
        can_view_history: false,
        can_edit_records: false,
        can_delete_records: false,
        is_clinic_admin: false,
        can_edit_other_provider_event: false,
        can_download_patient_reports: false,
        can_prescribe_medications: false,
        can_dispense_medications: false,
        can_delete_patient_visits: false,
        can_delete_patient_records: false,
        created_by: currentUserId,
        last_modified_by: currentUserId,
        created_at: new Date(),
        updated_at: new Date(),
      };

      setPermissions((prev) => [...prev, newPermission]);
      setSelectedClinicId("");
      toast.success(t("users.permissionsPage.added"));
    } catch (error) {
      Logger.error({ msg: "Failed to add clinic permissions:", error });
      toast.error(t("users.permissionsPage.addFailed"));
    } finally {
      setIsAddingClinic(false);
    }
  };

  const handleApplyProfile = async () => {
    if (!profileClinicId || !profileId) return;
    setIsApplyingProfile(true);
    try {
      const result = await applyPrasProfileToUser({
        data: {
          userId: user.id,
          clinicId: profileClinicId,
          profileId,
        },
      });
      setPermissions((prev) => {
        const existing = prev.find((perm) => perm.clinic_id === profileClinicId);
        if (!existing) {
          return [
            ...prev,
            {
              user_id: user.id,
              clinic_id: profileClinicId,
              ...result.permissions,
              created_by: currentUserId,
              last_modified_by: currentUserId,
              created_at: new Date(),
              updated_at: new Date(),
            },
          ];
        }
        return prev.map((perm) =>
          perm.clinic_id === profileClinicId
            ? { ...perm, ...result.permissions }
            : perm,
        );
      });
      toast.success(
        t("users.permissionsPage.pras.applied", {
          name: t(`users.permissionsPage.pras.profiles.${result.profileId}.name`),
        }),
      );
      router.invalidate({ sync: true });
    } catch (error) {
      Logger.error({ msg: "Failed to apply PRAS profile:", error });
      toast.error(t("users.permissionsPage.pras.applyFailed"));
    } finally {
      setIsApplyingProfile(false);
    }
  };

  const availableClinics = clinics.filter(
    (clinic) => !permissions.some((p) => p.clinic_id === clinic.id),
  );

  return (
    <div className="container py-6">
      <div className="flex justify-between items-center mb-6">
        <div>
          <h1 className="text-2xl font-bold">{t("users.permissionsPage.title")}</h1>
          <p className="text-muted-foreground">
            {t("users.permissionsPage.managing", { name: user.name })}
          </p>
        </div>
        <Link to="/app/users">
          <Button variant="outline">{t("users.permissionsPage.back")}</Button>
        </Link>
      </div>

      <div className="space-y-6">
        {/* Add New Clinic Section */}
        <div className="flex items-center gap-4 p-4 border rounded-lg">
          <span className="font-medium">{t("users.permissionsPage.addLabel")}</span>
          <Select value={selectedClinicId} onValueChange={setSelectedClinicId}>
            <SelectTrigger className="w-64">
              <SelectValue placeholder={t("users.permissionsPage.clinicPlaceholder")} />
            </SelectTrigger>
            <SelectContent>
              {availableClinics.map((clinic) => (
                <SelectItem key={clinic.id} value={clinic.id}>
                  {clinic.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            onClick={handleAddClinic}
            disabled={!selectedClinicId || isAddingClinic}
          >
            {isAddingClinic
              ? t("users.permissionsPage.adding")
              : t("users.permissionsPage.addClinic")}
          </Button>
        </div>

        <div className="flex flex-wrap items-center gap-4 p-4 border rounded-lg">
          <span className="font-medium">{t("users.permissionsPage.pras.label")}</span>
          <Select value={profileClinicId} onValueChange={setProfileClinicId}>
            <SelectTrigger
              className="w-64"
              aria-label={t("users.permissionsPage.pras.clinicAria")}
            >
              <SelectValue
                placeholder={t("users.permissionsPage.clinicPlaceholder")}
              />
            </SelectTrigger>
            <SelectContent>
              {clinics.map((clinic) => (
                <SelectItem key={clinic.id} value={clinic.id}>
                  {clinic.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Select value={profileId} onValueChange={setProfileId}>
            <SelectTrigger
              className="w-64"
              aria-label={t("users.permissionsPage.pras.profileAria")}
            >
              <SelectValue
                placeholder={t("users.permissionsPage.pras.profilePlaceholder")}
              />
            </SelectTrigger>
            <SelectContent>
              {PRAS_PROFILES.map((profile) => (
                <SelectItem key={profile.id} value={profile.id}>
                  {t(`users.permissionsPage.pras.profiles.${profile.id}.name`)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            onClick={handleApplyProfile}
            disabled={!profileClinicId || !profileId || isApplyingProfile}
          >
            {isApplyingProfile
              ? t("users.permissionsPage.pras.applying")
              : t("users.permissionsPage.pras.apply")}
          </Button>
          <div className="w-full space-y-1 text-sm text-muted-foreground">
            <p>{t("users.permissionsPage.pras.hint")}</p>
            <ul className="list-disc pl-5">
              {PRAS_PROFILES.map((profile) => (
                <li key={profile.id}>
                  {t(`users.permissionsPage.pras.profiles.${profile.id}.name`)}
                  {": "}
                  {t(
                    `users.permissionsPage.pras.profiles.${profile.id}.description`,
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Permissions Table */}
        <div className="border rounded-lg">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{t("users.permissionsPage.columns.clinic")}</TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.registerPatients")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.viewHistory")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.editRecords")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.deleteRecords")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.clinicAdmin")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.editProviderEvent")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.downloadReports")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.prescribeMeds")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.dispenseMeds")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.deleteVisits")}
                </TableHead>
                <TableHead className="text-center">
                  {t("users.permissionsPage.columns.deletePatientRecords")}
                </TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {permissions.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={12} className="text-center py-8">
                    {t("users.permissionsPage.empty")}
                  </TableCell>
                </TableRow>
              ) : (
                permissions.map((permission) => {
                  const clinic = clinics.find(
                    (c) => c.id === permission.clinic_id,
                  );

                  return (
                    <TableRow key={permission.clinic_id}>
                      <TableCell className="font-medium">
                        {clinic?.name || t("users.permissionsPage.unknownClinic")}
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_register_patients}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_register_patients`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_register_patients",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_view_history}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_view_history`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_view_history",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_edit_records}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_edit_records`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_edit_records",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_delete_records}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_delete_records`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_delete_records",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.is_clinic_admin}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-is_clinic_admin`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "is_clinic_admin",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_edit_other_provider_event}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_edit_other_provider_event`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_edit_other_provider_event",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_download_patient_reports}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_download_patient_reports`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_download_patient_reports",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_prescribe_medications}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_prescribe_medications`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_prescribe_medications",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_dispense_medications}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_dispense_medications`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_dispense_medications",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_delete_patient_visits}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_delete_patient_visits`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_delete_patient_visits",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                      <TableCell className="text-center">
                        <Checkbox
                          checked={permission.can_delete_patient_records}
                          disabled={
                            updatingPermission ===
                            `${permission.clinic_id}-can_delete_patient_records`
                          }
                          onCheckedChange={(checked) =>
                            handlePermissionChange(
                              permission.clinic_id,
                              "can_delete_patient_records",
                              !!checked,
                            )
                          }
                        />
                      </TableCell>
                    </TableRow>
                  );
                })
              )}
            </TableBody>
          </Table>
        </div>
      </div>
    </div>
  );
}
