import { createFileRoute } from "@tanstack/react-router";
import { useForm } from "react-hook-form";
import { v1 as uuidV1 } from "uuid";
import { toast } from "sonner";

import DrugCatalogue from "@/models/drug-catalogue";
import EventForm from "@/models/event-form";
import { getCurrentUser } from "@/lib/server-functions/auth";
import User from "@/models/user";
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
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { SelectInput } from "@/components/select-input";
import { upperFirst } from "es-toolkit/compat";
import {
  getDrugById,
  saveDrug,
  updateDrug,
} from "@/lib/server-functions/drugs";
import { currencyCodesOptions } from "@/data/currencies";
import { Logger } from "@hikmahealth/js-utils";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const DEFAULT_FORM_VALUES: Partial<DrugCatalogue.ApiDrug> = {
  barcode: null,
  generic_name: "",
  brand_name: null,
  form: "",
  route: "",
  dosage_quantity: 0,
  dosage_units: "",
  manufacturer: null,
  sale_price: 0,
  sale_currency: "USD",
  min_stock_level: 0,
  max_stock_level: null,
  is_controlled: false,
  requires_refrigeration: false,
  is_active: true,
  notes: null,
  metadata: {},
  is_deleted: false,
};

export const Route = createFileRoute("/app/inventory/drug-catalogue/edit/$")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async ({ params }) => {
    const drugId = params["_splat"];

    const result: {
      drug: DrugCatalogue.ApiDrug | null;
      currentUser: User.EncodedT | null;
    } = {
      drug: null,
      currentUser: null,
    };

    if (drugId && typeof drugId === "string" && drugId !== "new") {
      const drugData = await getDrugById({ data: { id: drugId } });
      result.drug = drugData || null;
    }

    result.currentUser = (await getCurrentUser()) as User.EncodedT | null;

    return result;
  },
});

function RouteComponent() {
  const { t } = useAppTranslation();
  const { drug, currentUser } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  // Keyed off the loaded row, not the url: an id matching nothing leaves the
  // form on its defaults, so it is an add whatever the path said.
  const isEditing = drug !== null;

  const form = useForm<Partial<DrugCatalogue.ApiDrug>>({
    defaultValues: drug || DEFAULT_FORM_VALUES,
  });

  const onSubmit = async (values: Partial<DrugCatalogue.ApiDrug>) => {
    if (!currentUser) {
      toast.error(t("inventory.catalogue.loginRequired"));
      return;
    }

    try {
      if (drug) {
        // recorded_by_user_id rides along untouched: it names whoever entered
        // the drug, and the table has no separate last-edited-by column.
        await updateDrug({ data: { id: drug.id, drug: values } });
      } else {
        await saveDrug({
          data: {
            drug: {
              ...values,
              id: uuidV1(),
              recorded_by_user_id: currentUser.id,
            },
            isEdit: false,
          },
        });
      }

      toast.success(
        isEditing
          ? t("inventory.catalogue.updated")
          : t("inventory.catalogue.created"),
      );
      navigate({ to: "/app/inventory/drug-catalogue", reloadDocument: true });
    } catch (error) {
      Logger.error({ msg: "Error saving drug:", error });
      toast.error(t("inventory.catalogue.saveFailed"));
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-6">
      <div className="max-w-3xl">
        <h1 className="text-2xl font-bold mb-2">
          {isEditing
            ? t("inventory.catalogue.editTitle")
            : t("inventory.catalogue.createTitle")}
        </h1>
        <p className="text-muted-foreground mb-6">
          {isEditing
            ? t("inventory.catalogue.editIntro")
            : t("inventory.catalogue.createIntro")}
        </p>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
            {/* Basic Information Section */}
            <div className="space-y-4 border rounded-lg p-4">
              <h2 className="text-lg font-semibold">
                {t("inventory.catalogue.basic")}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="generic_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.genericName")}</FormLabel>
                      <FormDescription>
                        {t("inventory.catalogue.genericDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input {...field} value={field.value || ""} />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="brand_name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.brandName")}</FormLabel>
                      <FormDescription>
                        {t("inventory.catalogue.brandDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input {...field} value={field.value || ""} />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="barcode"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.barcode")}</FormLabel>
                      <FormDescription>
                        {t("inventory.catalogue.barcodeDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input {...field} value={field.value || ""} />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="manufacturer"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.manufacturer")}</FormLabel>

                      <FormDescription>
                        {t("inventory.catalogue.manufacturerDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input {...field} value={field.value || ""} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Drug Form and Dosage Section */}
            <div className="space-y-4 border rounded-lg p-4">
              <h2 className="text-lg font-semibold">
                {t("inventory.catalogue.formDosage")}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="form"
                  render={({ field }) => (
                    <SelectInput
                      label={t("inventory.catalogue.drugForm")}
                      data={EventForm.medicineForms.map((form) => ({
                        label: t(`inventory.forms.${form}`, {
                          defaultValue: upperFirst(form),
                        }),
                        value: form,
                      }))}
                      value={field.value || ""}
                      onChange={field.onChange}
                      clearable
                      className="w-full"
                      description={t("inventory.catalogue.drugFormDescription")}
                    />
                  )}
                />

                <FormField
                  control={form.control}
                  name="route"
                  render={({ field }) => (
                    <SelectInput
                      label={t("inventory.catalogue.route")}
                      data={EventForm.medicineRoutes.map((route) => ({
                        label: t(`inventory.routes.${route}`, {
                          defaultValue: upperFirst(route),
                        }),
                        value: route,
                      }))}
                      value={field.value || ""}
                      onChange={field.onChange}
                      clearable
                      className="w-full"
                      description={t("inventory.catalogue.routeDescription")}
                    />
                  )}
                />

                <FormField
                  control={form.control}
                  name="dosage_quantity"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.dosageQuantity")}</FormLabel>
                      <FormDescription>
                        {t("inventory.catalogue.dosageQuantityDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          value={field.value || 0}
                          onChange={(e) =>
                            field.onChange(parseFloat(e.target.value) || 0)
                          }
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="dosage_units"
                  render={({ field }) => (
                    <SelectInput
                      label={t("inventory.catalogue.dosageUnits")}
                      data={EventForm.doseUnits.map((unit) => ({
                        label: unit,
                        value: unit,
                      }))}
                      value={field.value || ""}
                      onChange={field.onChange}
                      clearable
                      className="w-full"
                      description={t("inventory.catalogue.dosageUnitsDescription")}
                    />
                  )}
                />
              </div>
            </div>

            {/* Pricing and Inventory Section */}
            <div className="space-y-4 border rounded-lg p-4">
              <h2 className="text-lg font-semibold">
                {t("inventory.catalogue.pricing")}
              </h2>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <FormField
                  control={form.control}
                  name="sale_price"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.salePrice")}</FormLabel>
                      <FormDescription>
                        {t("inventory.catalogue.salePriceDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          step="0.01"
                          value={field.value || 0}
                          onChange={(e) =>
                            field.onChange(parseFloat(e.target.value) || 0)
                          }
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="sale_currency"
                  render={({ field }) => (
                    <SelectInput
                      label={t("inventory.catalogue.currency")}
                      data={currencyCodesOptions}
                      value={field.value || "USD"}
                      onChange={field.onChange}
                      className="w-full"
                      description={t("inventory.catalogue.currencyDescription")}
                    />
                  )}
                />

                <FormField
                  control={form.control}
                  name="min_stock_level"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.minStock")}</FormLabel>
                      <FormDescription>
                        {t("inventory.catalogue.minStockDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          value={field.value || 0}
                          onChange={(e) =>
                            field.onChange(parseInt(e.target.value) || 0)
                          }
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="max_stock_level"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>{t("inventory.catalogue.maxStock")}</FormLabel>
                      <FormDescription>
                        {t("inventory.catalogue.maxStockDescription")}
                      </FormDescription>
                      <FormControl>
                        <Input
                          {...field}
                          type="number"
                          value={field.value || ""}
                          onChange={(e) =>
                            field.onChange(
                              e.target.value ? parseInt(e.target.value) : null,
                            )
                          }
                        />
                      </FormControl>

                      <FormMessage />
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Storage and Control Section */}
            <div className="space-y-4 border rounded-lg p-4">
              <h2 className="text-lg font-semibold">
                {t("inventory.catalogue.storage")}
              </h2>

              <div className="space-y-4">
                <FormField
                  control={form.control}
                  name="is_controlled"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>{t("inventory.catalogue.controlled")}</FormLabel>
                        <FormDescription>
                          {t("inventory.catalogue.controlledDescription")}
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="requires_refrigeration"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>{t("inventory.catalogue.refrigeration")}</FormLabel>
                        <FormDescription>
                          {t("inventory.catalogue.refrigerationDescription")}
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />

                <FormField
                  control={form.control}
                  name="is_active"
                  render={({ field }) => (
                    <FormItem className="flex flex-row items-start space-x-3 space-y-0">
                      <FormControl>
                        <Checkbox
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                      <div className="space-y-1 leading-none">
                        <FormLabel>{t("inventory.catalogue.active")}</FormLabel>
                        <FormDescription>
                          {t("inventory.catalogue.activeDescription")}
                        </FormDescription>
                      </div>
                    </FormItem>
                  )}
                />
              </div>
            </div>

            {/* Notes Section */}
            <div className="space-y-4 border rounded-lg p-4">
              <h2 className="text-lg font-semibold">
                {t("inventory.catalogue.additional")}
              </h2>

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("inventory.catalogue.notes")}</FormLabel>
                    <FormDescription>
                      {t("inventory.catalogue.notesDescription")}
                    </FormDescription>
                    <FormControl>
                      <Textarea
                        {...field}
                        value={field.value || ""}
                        rows={4}
                        placeholder={t("inventory.catalogue.notesPlaceholder")}
                      />
                    </FormControl>

                    <FormMessage />
                  </FormItem>
                )}
              />
            </div>

            {/* Action Buttons */}
            <div className="flex justify-end space-x-4">
              <Button
                type="button"
                variant="outline"
                onClick={() =>
                  navigate({ to: "/app/inventory/drug-catalogue" })
                }
              >
                {t("common.buttons.cancel")}
              </Button>
              <Button type="submit">
                {isEditing
                  ? t("inventory.catalogue.update")
                  : t("inventory.catalogue.add")}
              </Button>
            </div>
          </form>
        </Form>
      </div>
    </div>
  );
}
