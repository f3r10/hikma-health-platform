import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { useForm } from "react-hook-form";
import Prescription from "@/models/prescription";
import { v1 as uuidV1 } from "uuid";
import { Schema } from "effect";
import { sql } from "kysely";
import db from "@/db";
import { toast } from "sonner";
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
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { CalendarIcon } from "lucide-react";
import { cn, isValidUUID } from "@/lib/utils";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { Result } from "@/lib/result";
import { SelectInput } from "@/components/select-input";
import { getAllClinics } from "@/lib/server-functions/clinics";
import { getAllUsers } from "@/lib/server-functions/users";
import { getCurrentUser } from "@/lib/server-functions/auth";
import { PatientSearchSelect } from "@/components/patient-search-select";
import Clinic from "@/models/clinic";
import User from "@/models/user";
import type Patient from "@/models/patient";
import {
  PrescriptionForm,
  type PrescriptionFormValues,
  type PrescriptionItemValues,
} from "@/components/prescription-form";
import { Logger } from "@hikmahealth/js-utils";
import { clinicalMiddleware } from "@/middleware/auth";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";

const savePrescription = createServerFn({ method: "POST" })
  .validator(
    (data: {
      prescription: PrescriptionFormValues;
      items: PrescriptionItemValues[];
      id: string | null;
      currentUserName: string;
      currentClinicId: string;
    }) => data,
  )
  .middleware([clinicalMiddleware])
  .handler(async ({ data }) => {
    const { prescription, items, id, currentUserName, currentClinicId } = data;

    const prescriptionId = isValidUUID(id || "") ? id : null;

    return Prescription.API.save(
      prescriptionId,
      prescription,
      items,
      currentUserName,
      currentClinicId,
    );
  });

const getPrescriptionById = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .middleware([clinicalMiddleware])
  .handler(async ({ data }) => {
    const { id } = data;
    const res = await db
      .selectFrom(Prescription.Table.name)
      .where("id", "=", id)
      .where("is_deleted", "=", false)
      .selectAll()
      .executeTakeFirst();

    return res as unknown as Prescription.EncodedT | null;
  });

export const Route = createFileRoute("/app/prescriptions/edit/$")({
  beforeLoad: requireClinicalRoute,
  component: RouteComponent,
  loader: async ({ params }) => {
    const prescriptionId = params["_splat"];
    const result: {
      prescription: Prescription.EncodedT | null;
      users: User.EncodedT[];
      clinics: Clinic.EncodedT[];
      currentUser: User.EncodedT | null;
    } = { prescription: null, users: [], clinics: [], currentUser: null };

    if (prescriptionId && prescriptionId !== "new") {
      result.prescription = (await getPrescriptionById({
        data: { id: prescriptionId },
      })) as Prescription.EncodedT | null;
    }

    result.users = (await getAllUsers()) as User.EncodedT[];
    result.clinics = Result.getOrElse(
      await getAllClinics(),
      [],
    ) as Clinic.EncodedT[];
    result.currentUser = (await getCurrentUser()) as User.EncodedT | null;

    return result;
  },
});

const PRIORITY_VALUES = ["normal", "low", "high", "emergency"] as const;
const STATUS_VALUES = [
  "pending",
  "prepared",
  "picked-up",
  "not-picked-up",
  "partially-picked-up",
  "cancelled",
  "other",
] as const;

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const {
    prescription,
    users: providers,
    clinics,
    currentUser,
  } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const params = Route.useParams();
  const prescriptionId = params._splat;
  const isEditing = isValidUUID(prescriptionId || "");

  const form = useForm<Prescription.EncodedT>({
    defaultValues: prescription || {
      id: uuidV1(),
      patient_id: "",
      provider_id: currentUser?.id || "",
      filled_by: null,
      pickup_clinic_id: "",
      visit_id: null,
      priority: "normal",
      expiration_date: null,
      prescribed_at: new Date(),
      filled_at: null,
      status: "pending",
      items: [],
      notes: "",
      metadata: {},
      is_deleted: false,
      created_at: new Date(),
      updated_at: new Date(),
      deleted_at: null,
      last_modified: new Date(),
      server_created_at: new Date(),
    },
  });

  const onSubmit = async (
    prescription: PrescriptionFormValues,
    items: PrescriptionItemValues[],
  ) => {
    try {
      await savePrescription({
        data: {
          prescription,
          items,
          id: prescriptionId || null,
          currentUserName: currentUser?.name || "Unknown",
          currentClinicId: currentUser?.clinic_id || "Unknown",
        },
      });

      toast.success(
        isEditing ? t("prescriptions.updated") : t("prescriptions.created"),
      );

      navigate({ to: "/app/prescriptions" });
    } catch (error) {
      Logger.error(error);
      toast.error(
        isEditing
          ? t("prescriptions.updateFailed")
          : t("prescriptions.createFailed"),
      );
    }
  };

  return (
    <div className="container py-6">
      <h1 className="text-2xl font-bold mb-6">
        {isEditing ? t("prescriptions.editTitle") : t("prescriptions.createTitle")}
      </h1>

      <div className="grid grid-cols-1 gap-6 max-w-2xl">
        <div className="p-6">
          <PrescriptionForm
            onSubmit={(prescription, prescriptionItems) =>
              onSubmit(prescription, prescriptionItems)
            }
            onPickupClinicChange={Logger.log}
            providers={providers}
            clinics={clinics.map((cl) => ({ id: cl.id, name: cl.name }))}
            medications={[]}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 max-w-2xl">
        <div className="p-6">
          <Form {...form}>
            {/*If isEditing, do not allow changing the prescription items*/}
            <form contentEditable={!isEditing} className="space-y-6">
              <FormField
                control={form.control}
                name="patient_id"
                render={({ field }) => (
                  <FormItem>
                    <FormControl>
                      <PatientSearchSelect
                        label={t("prescriptions.edit.patient")}
                        value={field.value as Patient.EncodedT["id"] | null}
                        isMulti={false}
                        onChange={(value) => {
                          field.onChange(value?.id || null);
                        }}
                      />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="provider_id"
                render={({ field }) => (
                  <SelectInput
                    label={t("prescriptions.edit.provider")}
                    data={providers.map((provider) => ({
                      label: provider.name,
                      value: provider.id,
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder={t("prescriptions.edit.providerPlaceholder")}
                    className="w-full"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="pickup_clinic_id"
                render={({ field }) => (
                  <SelectInput
                    label={t("prescriptions.edit.pickupClinic")}
                    data={clinics.map((clinic) => ({
                      label: clinic.name,
                      value: clinic.id,
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder={t("prescriptions.edit.pickupPlaceholder")}
                    className="w-full"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="priority"
                render={({ field }) => (
                  <SelectInput
                    label={t("prescriptions.edit.priority")}
                    data={PRIORITY_VALUES.map((value) => ({
                      value,
                      label: t(`prescriptions.priority.${value}`),
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder={t("prescriptions.edit.priorityPlaceholder")}
                    className="w-full"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="expiration_date"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>{t("prescriptions.edit.expiration")}</FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant={"outline"}
                            className={cn(
                              "w-full pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground",
                            )}
                          >
                            {field.value ? (
                              formatDate(field.value, "PPP")
                            ) : (
                              <span>{t("prescriptions.edit.pickDate")}</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={
                            field.value ? new Date(field.value) : undefined
                          }
                          onSelect={(date) => {
                            if (date) {
                              field.onChange(date);
                            }
                          }}
                          initialFocus
                        />
                      </PopoverContent>
                    </Popover>
                    <FormMessage />
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <SelectInput
                    label={t("prescriptions.edit.status")}
                    data={STATUS_VALUES.map((value) => ({
                      value,
                      label: t(`prescriptions.status.${value}`),
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder={t("prescriptions.edit.statusPlaceholder")}
                    className="w-full"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("prescriptions.edit.notes")}</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder={t("prescriptions.edit.notesPlaceholder")}
                        className="resize-none"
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
                  onClick={() => navigate({ to: "/app/prescriptions" })}
                >
                  {t("common.buttons.cancel")}
                </Button>
                <Button type="submit">
                  {isEditing ? t("prescriptions.update") : t("prescriptions.create")}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </div>
  );
}
