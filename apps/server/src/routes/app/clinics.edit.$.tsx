import { zodResolver } from "@hookform/resolvers/zod";
import {
  createFileRoute,
  useNavigate,
  useParams,
} from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useEffect, useMemo, useRef } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

import { Button } from "@/components/ui/button";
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
import db from "@/db";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { logAdminAudit } from "@/lib/server-functions/audit";
import { adminMiddleware, superAdminMiddleware } from "@/middleware/auth";
import Clinic from "@/models/clinic";
import { Logger } from "@hikmahealth/js-utils";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const buildFormSchema = (nameRequired: string) =>
  z.object({
    name: z.string().min(1, nameRequired),
    country: z.string().optional(),
    city: z.string().optional(),
    address: z.string().optional(),
  });

type FormValues = z.infer<ReturnType<typeof buildFormSchema>>;

const getClinicById = createServerFn({ method: "GET" })
  .validator((data: { id: string }) => data)
  .middleware([adminMiddleware])
  .handler(async ({ data }) => {
    const clinic = await db
      .selectFrom("clinics")
      .where("id", "=", data.id)
      .where("is_deleted", "=", false)
      .selectAll()
      .executeTakeFirst();

    return clinic;
  });

const saveClinic = createServerFn({ method: "POST" })
  .validator(
    (data: {
      id?: string;
      name: string;
      country?: string | null;
      city?: string | null;
      address?: string | null;
    }) => data,
  )
  .middleware([superAdminMiddleware])
  .handler(async ({ data, context }) => {
    const clinicId = await Clinic.save({
      id: data.id,
      name: data.name,
      country: data.country,
      city: data.city,
      address: data.address,
    });
    await logAdminAudit(context.userId, {
      actionType: clinicId === data.id ? "UPDATE" : "CREATE",
      tableName: "clinics",
      rowId: clinicId,
      changes: { fields: ["name", "country", "city", "address"] },
    });
    return clinicId;
  });

export const Route = createFileRoute("/app/clinics/edit/$")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async ({ params }) => {
    const clinicId = params["_splat"];
    if (!clinicId || clinicId === "new") {
      return { clinic: null };
    }
    return { clinic: await getClinicById({ data: { id: clinicId } }) };
  },
});

function RouteComponent() {
  const { t } = useAppTranslation();
  const navigate = useNavigate();
  const { clinic } = Route.useLoaderData();
  const params = Route.useParams();
  const clinicId = params._splat;
  const isEditing = !!clinicId && clinicId !== "new";
  const formSchema = useMemo(
    () => buildFormSchema(t("clinics.edit.nameRequired")),
    [t],
  );
  const formSchemaRef = useRef(formSchema);
  formSchemaRef.current = formSchema;

  const form = useForm<FormValues>({
    resolver: (values, context, options) =>
      zodResolver(formSchemaRef.current)(values, context, options),
    defaultValues: {
      name: clinic?.name || "",
      country: clinic?.country || "",
      city: clinic?.city || "",
      address: clinic?.address || "",
    },
  });

  const onSubmit = async (values: FormValues) => {
    try {
      await saveClinic({
        data: {
          id: clinic?.id || undefined,
          name: values.name,
          country: values.country,
          city: values.city,
          address: values.address,
        },
      });

      toast.success(
        isEditing ? t("clinics.edit.updated") : t("clinics.edit.created"),
      );
      navigate({ to: "/app/clinics" });
    } catch (error) {
      Logger.error({ msg: "Error saving clinic:", error });
      toast.error(t("clinics.edit.saveFailed"));
    }
  };

  return (
    <div className="container py-4">
      <div className="max-w-md">
        <h1 className="text-xl font-bold mb-2">
          {isEditing
            ? t("clinics.edit.titleEdit")
            : t("clinics.edit.titleCreate")}
        </h1>
        <p className="text-muted-foreground mb-6">
          {isEditing
            ? t("clinics.edit.descriptionEdit")
            : t("clinics.edit.descriptionCreate")}
        </p>
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            <FormField
              control={form.control}
              name="name"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("clinics.edit.name")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t("clinics.edit.namePlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {t("clinics.edit.nameDescription")}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="country"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("clinics.edit.country")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t("clinics.edit.countryPlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="city"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("clinics.edit.city")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t("clinics.edit.cityPlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="address"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t("clinics.edit.address")}</FormLabel>
                  <FormControl>
                    <Input
                      placeholder={t("clinics.edit.addressPlaceholder")}
                      {...field}
                    />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <div className="flex gap-3">
              <Button
                type="button"
                variant="outline"
                onClick={() => navigate({ to: "/app/clinics" })}
              >
                {t("common.buttons.cancel")}
              </Button>
              <Button type="submit">
                {isEditing
                  ? t("clinics.edit.update")
                  : t("clinics.edit.create")}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
}
