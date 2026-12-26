import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import User from "@/models/user";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { Link } from "@tanstack/react-router";
import { Logger } from "@hikmahealth/js-utils";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { getAllClinics } from "@/lib/server-functions/clinics";
import { Result } from "@/lib/result";
import upperFirst from "lodash/upperFirst";
import { getCurrentUserId } from "@/lib/server-functions/auth";
import { toast } from "sonner";
import { v1 as uuidV1 } from "uuid";
import { Either, Schema, Option } from "effect";
import { permissionsMiddleware } from "@/middleware/auth";

import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  currentUserHasRole,
  getClinicAreasForAssignment,
  getUserAssignedAreas,
  getUserById,
  resetUserPassword,
  saveUserAreaAssignments,
} from "@/lib/server-functions/users";
import type { ClinicArea } from "@/lib/user-area-assignment";
import UserClinicPermissions from "@/models/user-clinic-permissions";
import If from "@/components/if";
import { useImmerReducer } from "use-immer";
import {
  changedFieldNames,
  logAdminAudit,
} from "@/lib/server-functions/audit";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const updateUser = createServerFn({ method: "POST" })
  .validator(
    (data: {
      id: string;
      user: Omit<
        User.EncodedT,
        | "hashed_password"
        | "created_at"
        | "updated_at"
        | "last_modified"
        | "server_created_at"
        | "deleted_at"
      >;
    }) => data,
  )
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    if (
      !context.userId ||
      (context.role !== User.ROLES.ADMIN &&
        context.role !== User.ROLES.SUPER_ADMIN)
    ) {
      return Promise.reject({
        message: "Unauthorized: Insufficient permissions",
        source: "updateUser",
      });
    }

    await UserClinicPermissions.API.isAuthorizedWithClinic(
      data.user.clinic_id,
      "is_clinic_admin",
    );

    const before = await User.API.getById(data.id);
    const res = await User.API.update(data.id, data.user);
    if (res && before) {
      const after: Record<string, unknown> = { ...data.user };
      const fields = changedFieldNames(before, after);
      await logAdminAudit(context.userId, {
        actionType: "UPDATE",
        tableName: "users",
        rowId: data.id,
        changes: {
          fields,
          ...(fields.includes("role")
            ? { role: { old: before.role, new: data.user.role } }
            : {}),
          ...(fields.includes("clinic_id")
            ? { clinic_id: { old: before.clinic_id, new: data.user.clinic_id } }
            : {}),
        },
      });
    }
    return res;
  });

const registerUser = createServerFn({ method: "POST" })
  .validator((data: { user: User.EncodedT; creatorId: string }) => ({
    user: data.user,
    creatorId: data.creatorId,
  }))
  .middleware([permissionsMiddleware])
  .handler(async ({ data, context }) => {
    if (
      !context.userId ||
      (context.role !== User.ROLES.ADMIN &&
        context.role !== User.ROLES.SUPER_ADMIN)
    ) {
      return Promise.reject({
        message: "Unauthorized: Insufficient permissions",
        source: "registerUser",
      });
    }

    await UserClinicPermissions.API.isAuthorizedWithClinic(
      data.user.clinic_id,
      "is_clinic_admin",
    );

    // Only a super admin may create a super admin.
    if (
      context.role !== User.ROLES.SUPER_ADMIN &&
      data.user.role === User.ROLES.SUPER_ADMIN
    ) {
      return Promise.reject({
        message:
          "Unauthorized: Insufficient permissions. A non super admin cannot create a super admin user",
      });
    }

    const res = await User.API.create(data.user, data.creatorId);
    if (res) {
      await logAdminAudit(context.userId, {
        actionType: "CREATE",
        tableName: "users",
        rowId: res,
        changes: { role: data.user.role, clinic_id: data.user.clinic_id },
      });
    }
    return res;
  });

const userFormSchema = Schema.Struct({
  name: Schema.NonEmptyTrimmedString,
  email: Schema.NonEmptyTrimmedString,
  clinic_id: Schema.OptionFromNullOr(Schema.String),
  role: User.RoleSchema,
  password: Schema.OptionFromNullOr(Schema.String),
});

type UserFormValues = typeof userFormSchema.Encoded;

export const Route = createFileRoute("/app/users/edit/$")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async ({ params }) => {
    const userId = params._splat === "new" ? null : params._splat;
    const user = await getUserById({ data: { id: userId } });
    const clinicId = user?.clinic_id ?? null;
    return {
      user,
      clinics: Result.getOrElse(await getAllClinics(), []),
      currentUserId: await getCurrentUserId(),
      isSuperAdmin: await currentUserHasRole({ data: { role: "super_admin" } }),
      areas: clinicId
        ? await getClinicAreasForAssignment({ data: { clinicId } })
        : [],
      assignedDepartmentIds:
        userId && clinicId
          ? (
              await getUserAssignedAreas({
                data: { userId, clinicId },
              })
            ).map((area) => area.departmentId)
          : [],
    };
  },
});

function RouteComponent() {
  const { t } = useAppTranslation();
  const {
    user,
    clinics,
    currentUserId,
    isSuperAdmin,
    areas: initialAreas,
    assignedDepartmentIds: initialAssignedDepartmentIds,
  } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const userId = Route.useParams()._splat;
  const isEditMode = Boolean(userId && user);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [areas, setAreas] = useState<ClinicArea[]>(initialAreas);
  const [assignedDepartmentIds, setAssignedDepartmentIds] = useState<string[]>(
    initialAssignedDepartmentIds,
  );
  const [areasError, setAreasError] = useState<string | null>(null);

  const form = useForm<UserFormValues>({
    // resolver: userFormSchema.resolve(userFormSchema),
    defaultValues: {
      name: user?.name || "",
      email: user?.email || "",
      role: user?.role || undefined,
      clinic_id: user?.clinic_id || undefined,
      password: "",
    },
  });

  const selectedClinicId = form.watch("clinic_id");

  useEffect(() => {
    let cancelled = false;
    const loadAreas = async () => {
      if (!selectedClinicId) {
        setAreas([]);
        setAssignedDepartmentIds([]);
        setAreasError(null);
        return;
      }
      try {
        const nextAreas = await getClinicAreasForAssignment({
          data: { clinicId: selectedClinicId },
        });
        if (cancelled) return;
        setAreas(nextAreas);
        setAreasError(null);
        if (selectedClinicId === user?.clinic_id) {
          setAssignedDepartmentIds(initialAssignedDepartmentIds);
        } else {
          setAssignedDepartmentIds([]);
        }
      } catch (error) {
        Logger.error({ msg: "Failed to load brigade areas:", error });
        if (!cancelled) {
          setAreas([]);
          setAreasError(t("users.form.areasLoadFailed"));
        }
      }
    };
    void loadAreas();
    return () => {
      cancelled = true;
    };
  }, [selectedClinicId, user?.clinic_id, initialAssignedDepartmentIds, t]);

  const persistAreas = async (
    targetUserId: string,
    clinicId: string | null | undefined,
    previousClinicId?: string | null,
  ) => {
    if (!clinicId) return;
    await saveUserAreaAssignments({
      data: {
        userId: targetUserId,
        clinicId,
        departmentIds: assignedDepartmentIds,
        previousClinicId,
      },
    });
  };

  const onSubmit = async (data: UserFormValues) => {
    setIsSubmitting(true);
    try {
      if (isEditMode && userId && typeof userId === "string") {
        await updateUser({ data: { id: userId, user: data } });
        await persistAreas(userId, data.clinic_id, user?.clinic_id);
        navigate({ to: "/app/users" });
        toast.success(t("users.form.updated"));
      } else {
        const newUser = User.UserSchema.make({
          id: uuidV1(),
          name: data.name,
          role: data.role,
          email: data.email,
          hashed_password: data.password as string,
          instance_url: Option.none(),
          clinic_id: Option.fromNullable(data.clinic_id),
          is_deleted: false,
          updated_at: new Date(),
          last_modified: new Date(),
          server_created_at: new Date(),
          deleted_at: Option.none(),
          created_at: new Date(),
        });
        const res = Schema.encodeUnknownEither(User.UserSchema)(newUser);
        Either.match(res, {
          onLeft: (error) => {
            Logger.error({ msg: "Failed to encode user:", error });
            toast.error(t("users.form.createFailed"));
          },
          onRight: (user) => {
            registerUser({
              data: {
                user,
                creatorId: currentUserId || "",
              },
            })
              .then(async (createdId) => {
                if (createdId) {
                  await persistAreas(createdId, data.clinic_id);
                }
                toast.success(t("users.form.created"));
                navigate({ to: "/app/users" });
              })
              .catch((error) => {
                Logger.error({ msg: "Failed to create user:", error });
                toast.error(error.message);
              });
          },
        });
      }
    } catch (error) {
      Logger.error({ msg: "Error submitting form:", error });
      toast.error(t("users.form.createFailed"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="container py-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">
          {isEditMode ? t("users.form.editTitle") : t("users.form.createTitle")}
        </h1>
      </div>

      <div className="max-w-xl">
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(onSubmit)}
            className="space-y-6"
            autoComplete="off"
            autoSave="off"
          >
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("users.form.name")}</FormLabel>
                  <FormControl>
                    <Input placeholder={t("users.form.namePlaceholder")} {...field} />
                  </FormControl>
                  <FormDescription>
                    {t("users.form.nameDescription")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="email"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("users.form.email")}</FormLabel>
                  <FormControl>
                    <Input
                      type="email"
                      autoCapitalize="none"
                      aria-autocomplete="none"
                      autoComplete="off"
                      autoCorrect="off"
                      autoSave="off"
                      placeholder={t("users.form.emailPlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {t("users.form.emailDescription")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="clinic_id"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("users.form.clinic")}</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value || undefined}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t("users.form.clinicPlaceholder")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {clinics?.map((clinic) => (
                        <SelectItem key={clinic.id} value={clinic.id}>
                          {clinic.name || t("users.form.unnamedClinic")}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    {t("users.form.clinicDescription")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium">{t("users.form.areas")}</p>
                <p className="text-sm text-muted-foreground">
                  {t("users.form.areasDescription")}
                </p>
              </div>
              {!selectedClinicId ? (
                <p className="text-sm text-muted-foreground">
                  {t("users.form.areasNeedBrigade")}
                </p>
              ) : areasError ? (
                <p className="text-sm text-destructive">{areasError}</p>
              ) : areas.length === 0 ? (
                <p className="text-sm text-muted-foreground">
                  {t("users.form.areasEmpty")}
                </p>
              ) : (
                <div className="grid gap-2 rounded-md border p-3">
                  {areas.map((area) => {
                    const checked = assignedDepartmentIds.includes(area.id);
                    return (
                      <label
                        key={area.id}
                        className="flex items-center gap-2 text-sm"
                      >
                        <Checkbox
                          checked={checked}
                          onCheckedChange={(value) => {
                            setAssignedDepartmentIds((current) =>
                              value === true
                                ? [...new Set([...current, area.id])]
                                : current.filter((id) => id !== area.id),
                            );
                          }}
                        />
                        <span>{area.name}</span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            <FormField
              control={form.control}
              name="role"
              disabled={currentUserId === userId}
              render={({ field }) => (
                <FormItem>
                  <FormLabel>
                    {currentUserId === userId
                      ? t("users.form.roleLocked")
                      : t("users.form.role")}{" "}
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <Badge variant="outline">{t("users.form.roleHelp")}</Badge>
                      </TooltipTrigger>
                      <TooltipContent>
                        <p>{t("users.form.roleRegistrar")}</p>
                        <p>{t("users.form.roleProvider")}</p>
                        <p>{t("users.form.roleAdmin")}</p>
                        <p>{t("users.form.roleSuperAdmin")}</p>
                      </TooltipContent>
                    </Tooltip>
                  </FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                    disabled={currentUserId === userId}
                  >
                    <FormControl>
                      <SelectTrigger className="w-full">
                        <SelectValue placeholder={t("users.form.rolePlaceholder")} />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {User.roles.map((role) => (
                        <SelectItem key={role} value={role}>
                          {t(`users.form.roles.${role}`, {
                            defaultValue: upperFirst(role),
                          })}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    {t("users.form.roleDescription")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {!isEditMode && (
              <FormField
                control={form.control}
                name="password"
                disabled={currentUserId === userId}
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("users.form.password")}</FormLabel>
                    <FormControl>
                      <Input
                        type="password"
                        disabled={currentUserId === userId}
                        autoCapitalize="none"
                        aria-autocomplete="none"
                        autoComplete="off"
                        autoCorrect="off"
                        autoSave="off"
                        placeholder={
                          isEditMode
                            ? t("users.form.passwordKeep")
                            : t("users.form.passwordPlaceholder")
                        }
                        {...field}
                        value={field.value || ""}
                      />
                    </FormControl>
                    <FormDescription>
                      {isEditMode
                        ? t("users.form.passwordEditDescription")
                        : t("users.form.passwordCreateDescription")}
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}
            <div className="flex justify-end gap-4">
              <Button type="button" variant="outline" asChild>
                <Link to="/app/users/">{t("common.buttons.cancel")}</Link>
              </Button>
              <Button type="submit" disabled={isSubmitting}>
                {isSubmitting
                  ? t("users.form.saving")
                  : isEditMode
                    ? t("users.form.updateUser")
                    : t("users.form.createUser")}
              </Button>
            </div>
          </form>
        </Form>
        <hr className="my-8" />
      </div>

      <If show={isEditMode && isSuperAdmin && user !== null}>
        <UserPasswordResetForm userId={user?.id || ""} />
      </If>
    </div>
  );
}

type PasswordForm = {
  password: string;
  confirmPassword: string;
};

type PasswordFieldAction =
  | {
      type: "SET_PASSWORD" | "SET_CONFIRM_PASSWORD";
      payload: string;
    }
  | {
      type: "RESET";
    };

function reducer(state: PasswordForm, action: PasswordFieldAction) {
  switch (action.type) {
    case "SET_PASSWORD":
      return { ...state, password: action.payload };
    case "SET_CONFIRM_PASSWORD":
      return { ...state, confirmPassword: action.payload };
    case "RESET":
      return { password: "", confirmPassword: "" };
    default:
      return state;
  }
}

function UserPasswordResetForm({ userId }: { userId: string }) {
  const { t } = useAppTranslation();
  const [passwordFields, dispatch] = useImmerReducer(reducer, {
    password: "",
    confirmPassword: "",
  } as PasswordForm);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSave = () => {
    if (passwordFields.password !== passwordFields.confirmPassword) {
      toast.error(t("users.form.passwordMismatch"));
      return;
    }

    if (!passwordFields.password) {
      toast.error(t("users.form.passwordEmpty"));
      return;
    }

    const confirmed = window.confirm(t("users.form.resetConfirm"));

    if (confirmed) {
      setIsSubmitting(true);
      resetUserPassword({
        data: { password: passwordFields.password, userId },
      })
        .then(() => {
          toast.success(t("users.form.resetSuccess"));
          dispatch({ type: "RESET" });
        })
        .catch((error) => {
          Logger.error({ msg: "Failed to reset password:", error });
          toast.error(t("users.form.resetFailed"));
        })
        .finally(() => {
          setIsSubmitting(false);
        });
    }
  };

  if (!userId) {
    return null;
  }

  return (
    <div className="max-w-xl pt-4 space-y-4">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-xl">{t("users.form.changePassword")}</h1>
      </div>

      <Input
        label={t("users.form.newPassword")}
        type="password"
        placeholder={t("users.form.newPasswordPlaceholder")}
        value={passwordFields.password}
        onChange={(e) =>
          dispatch({ type: "SET_PASSWORD", payload: e.target.value })
        }
      />
      <Input
        label={t("users.form.confirmPassword")}
        type="password"
        placeholder={t("users.form.confirmPasswordPlaceholder")}
        value={passwordFields.confirmPassword}
        onChange={(e) =>
          dispatch({ type: "SET_CONFIRM_PASSWORD", payload: e.target.value })
        }
      />

      <div className="flex justify-end gap-4">
        <Button type="button" onClick={handleSave} disabled={isSubmitting}>
          {isSubmitting ? t("users.form.updating") : t("users.form.updatePassword")}
        </Button>
      </div>
    </div>
  );
}
