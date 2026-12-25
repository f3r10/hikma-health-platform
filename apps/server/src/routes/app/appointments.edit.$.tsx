import If from "@/components/if";
import { PatientSearchSelect } from "@/components/patient-search-select";
import { SelectInput } from "@/components/select-input";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Checkbox } from "@/components/ui/checkbox";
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
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { Textarea } from "@/components/ui/textarea";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { Result } from "@/lib/result";
import { getAppointmentById } from "@/lib/server-functions/appointments";
import { getCurrentUser } from "@/lib/server-functions/auth";
import { getAllClinics, getClinicById } from "@/lib/server-functions/clinics";
import { getPatientById } from "@/lib/server-functions/patients";
import { getAllUsers } from "@/lib/server-functions/users";
import { cn } from "@/lib/utils";
import { adminMiddleware } from "@/middleware/auth";
import Appointment from "@/models/appointment";
import type Clinic from "@/models/clinic";
import type ClinicDepartment from "@/models/clinic-department";
import type Patient from "@/models/patient";
import type User from "@/models/user";
import { Logger } from "@hikmahealth/js-utils";
import { createFileRoute } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { CalendarIcon } from "lucide-react";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import Select from "react-select";
import { toast } from "sonner";
import { v1 as uuidV1 } from "uuid";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const saveAppointment = createServerFn({ method: "POST" })
  .validator(
    (data: {
      appointment: Appointment.EncodedT;
      id: string | null;
      currentUserName: string;
    }) => data,
  )
  .middleware([adminMiddleware])
  .handler(async ({ data }) => {
    const { appointment, id, currentUserName } = data;
    Logger.log({ appointment, id, currentUserName });
    return await Appointment.API.save(id, appointment, currentUserName);
  });

export const Route = createFileRoute("/app/appointments/edit/$")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async ({ params, location }) => {
    const appointmentId = params["_splat"];

    let patientId: string | null = null;
    if (!appointmentId || typeof appointmentId !== "string") {
      patientId =
        (location.search as { patientId?: string })?.patientId || null;
    }

    const result: {
      appointment: Appointment.EncodedT | null;
      users: User.EncodedT[];
      clinics: Clinic.EncodedT[];
      currentUser: User.EncodedT | null;
      patient: Patient.EncodedT | null;
    } = {
      appointment: null,
      users: [],
      clinics: [],
      currentUser: null,
      patient: null,
    };
    if (appointmentId) {
      result.appointment = (await getAppointmentById({
        data: { id: appointmentId },
      })) as Appointment.EncodedT | null;
      patientId = result?.appointment?.patient_id || null;
    }

    result.users = (await getAllUsers()) as User.EncodedT[];
    result.clinics = Result.getOrElse(
      await getAllClinics(),
      [],
    ) as Clinic.EncodedT[];
    result.currentUser = (await getCurrentUser()) as User.EncodedT | null;
    if (patientId) {
      const patientResult = await getPatientById({
        data: { id: patientId },
      });
      result.patient = patientResult?.patient || null;
    }
    return result;
  },
});

const durationValues = [
  { labelKey: "appointments.edit.durationOptions.unknown", value: 0 },
  { labelKey: "appointments.edit.durationOptions.m15", value: 15 },
  { labelKey: "appointments.edit.durationOptions.m30", value: 30 },
  { labelKey: "appointments.edit.durationOptions.m45", value: 45 },
  { labelKey: "appointments.edit.durationOptions.h1", value: 60 },
  { labelKey: "appointments.edit.durationOptions.h2", value: 60 * 2 },
  { labelKey: "appointments.edit.durationOptions.h3", value: 60 * 3 },
  { labelKey: "appointments.edit.durationOptions.h8", value: 60 * 8 },
] as const;

const reasonValues = [
  // { labelKey: "appointments.walkIn", value: "walk-in" },
  { labelKey: "appointments.edit.reasons.doctorVisit", value: "doctor-visit" },
  { labelKey: "appointments.edit.reasons.screening", value: "screening" },
  { labelKey: "appointments.edit.reasons.referral", value: "referral" },
  { labelKey: "appointments.edit.reasons.checkup", value: "checkup" },
  { labelKey: "appointments.edit.reasons.followUp", value: "follow-up" },
  { labelKey: "appointments.edit.reasons.counselling", value: "counselling" },
  { labelKey: "appointments.edit.reasons.procedure", value: "procedure" },
  {
    labelKey: "appointments.edit.reasons.investigation",
    value: "investigation",
  },
  { labelKey: "appointments.edit.reasons.other", value: "other" },
] as const;

const statusValues = [
  { labelKey: "appointments.status.pending", value: "pending" },
  { labelKey: "appointments.status.confirmed", value: "confirmed" },
  { labelKey: "appointments.status.cancelled", value: "cancelled" },
  { labelKey: "appointments.status.completed", value: "completed" },
  { labelKey: "appointments.status.checkedIn", value: "checked_in" },
] as const;

const DEFAULT_FORM_VALUES: Partial<Appointment.EncodedT> = {
  provider_id: null,
  clinic_id: "",
  patient_id: "",
  user_id: "",
  current_visit_id: "",
  fulfilled_visit_id: null,
  timestamp: new Date(),
  duration: 0,
  reason: "",
  notes: "",
  status: "pending" as const,
  metadata: {},
  departments: [],
  is_walk_in: false,
  is_deleted: false,
  created_at: new Date(),
  updated_at: new Date(),
  last_modified: new Date(),
  server_created_at: new Date(),
  deleted_at: null,
};

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const {
    appointment,
    users: providers,
    clinics,
    currentUser,
    patient,
  } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const params = Route.useParams();
  const appointmentId = params._splat;
  const isEditing = !!appointmentId;

  Logger.log({ appointment });

  const [submitting, setSubmitting] = useState(false);
  const [availableDepartments, setAvailableDepartments] = useState<
    ClinicDepartment.EncodedT[]
  >([]);

  const form = useForm<Appointment.EncodedT>({
    defaultValues: {
      ...DEFAULT_FORM_VALUES,
      ...appointment,
      patient_id: patient?.id || "",
      provider_id: currentUser?.id || "",
    } as Appointment.EncodedT,
  });

  const onSubmit = async (values: Appointment.EncodedT) => {
    if (!currentUser || submitting) return;
    setSubmitting(true);
    try {
      await saveAppointment({
        data: {
          appointment: {
            ...values,
            id: appointment?.id || uuidV1(),
            user_id: currentUser?.id || "",
          },
          id: isEditing ? appointment?.id || null : null,
          currentUserName: currentUser?.name || "",
        },
      });

      toast.success(
        isEditing
          ? t("appointments.edit.updated")
          : t("appointments.edit.created"),
      );
      navigate({ to: "/app/appointments" });
    } catch (error) {
      Logger.error({ msg: "Error saving appointment:", error });
      toast.error(t("appointments.edit.saveFailed"));
    } finally {
      setSubmitting(false);
    }
  };

  Logger.log({ mgs: "Selected Clinic:", clinicId: form.watch("clinic_id") });

  const selectedClinic = form.watch("clinic_id");

  useEffect(() => {
    const handleDepartmentsUpdate = async () => {
      if (selectedClinic) {
        try {
          const clinicResponse = await getClinicById({
            data: { id: selectedClinic },
          });
          if (clinicResponse.ok && clinicResponse.data.departments) {
            setAvailableDepartments(clinicResponse.data.departments);

            const currentDepartments = form.getValues("departments");
            if (!currentDepartments || currentDepartments.length === 0) {
              // Don't auto-populate departments, let user select them
              form.setValue("departments", []);
            }
          }
        } catch (error) {
          Logger.error({ msg: "Failed to fetch departments:", error });
          setAvailableDepartments([]);
        }
      } else {
        setAvailableDepartments([]);
        form.setValue("departments", []);
      }
    };

    handleDepartmentsUpdate();
  }, [selectedClinic]);

  // TODO: Default provider and clinic selection based on who is the current use

  Logger.log(form.watch());

  return (
    <div className="">
      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-2xl">
          <h1 className="text-xl font-bold mb-2">
            {isEditing
              ? t("appointments.edit.titleEdit")
              : t("appointments.edit.titleCreate")}
          </h1>
          <p className="text-muted-foreground mb-6">
            {isEditing
              ? t("appointments.edit.descriptionEdit")
              : t("appointments.edit.descriptionCreate")}
          </p>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
              <div className="grid grid-cols-1 gap-4">
                <FormField
                  control={form.control}
                  name="is_walk_in"
                  render={({ field }) => (
                    <FormItem>
                      <FormControl>
                        <Checkbox
                          label={t("appointments.walkIn")}
                          description={t("appointments.edit.walkInDescription")}
                          checked={field.value}
                          onCheckedChange={field.onChange}
                        />
                      </FormControl>
                    </FormItem>
                  )}
                />
              </div>
              <PatientSearchSelect
                onChange={(patient) =>
                  form.setValue("patient_id", patient?.id || "")
                }
                value={patient?.id || ""}
                defaultValue={patient?.id || ""}
                defaultPatients={patient ? [patient] : []}
                label={t("appointments.edit.patient")}
                clearable
                description={t("appointments.edit.patientDescription")}
                withAsterisk
              />
              <FormField
                control={form.control}
                name="provider_id"
                render={({ field }) => (
                  <SelectInput
                    label={t("appointments.edit.provider")}
                    placeholder={t("appointments.selectOption")}
                    data={providers.map((provider) => ({
                      label: provider.name,
                      value: provider.id,
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    clearable
                    className="w-full"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="clinic_id"
                render={({ field }) => (
                  <SelectInput
                    label={t("appointments.edit.clinic")}
                    placeholder={t("appointments.selectOption")}
                    data={clinics.map((clinic) => ({
                      label: clinic.name || t("appointments.unknown"),
                      value: clinic.id,
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    clearable
                    className="w-full"
                  />
                )}
              />

              <If show={selectedClinic.length > 0}>
                <FormField
                  control={form.control}
                  name="departments"
                  render={({ field }) => {
                    const selectedDepartments = field.value || [];

                    const departmentOptions = availableDepartments.map(
                      (dept) => ({
                        value: dept.id,
                        label: dept.name,
                        department: dept,
                      }),
                    );

                    const currentValue = selectedDepartments.map((dept) => ({
                      value: dept.id,
                      label:
                        availableDepartments.find((d) => d.id === dept.id)
                          ?.name || dept.id,
                      department: availableDepartments.find(
                        (d) => d.id === dept.id,
                      ),
                    }));

                    return (
                      <FormItem>
                        <FormLabel>
                          {t("appointments.edit.departments")}
                        </FormLabel>
                        <Select
                          isMulti
                          options={departmentOptions}
                          value={currentValue}
                          onChange={(selected) => {
                            const newDepartments = (selected || []).map(
                              (option) => ({
                                id: option.value,
                                name: option.label,
                                seen_at: null,
                                seen_by: null,
                                status: "pending" as const,
                              }),
                            );

                            // Preserve existing data for departments that were already selected
                            const updatedDepartments = newDepartments.map(
                              (newDept) => {
                                const existing = selectedDepartments.find(
                                  (d: any) => d.id === newDept.id,
                                );
                                if (existing) {
                                  return existing; // Keep existing data
                                }
                                return newDept; // New department with defaults
                              },
                            );

                            field.onChange(updatedDepartments);
                          }}
                          placeholder={t(
                            "appointments.edit.departmentsPlaceholder",
                          )}
                          className="basic-multi-select"
                          classNamePrefix="select"
                          // styles={{
                          //   control: (base) => ({
                          //     ...base,
                          //     minHeight: "36px",
                          //     backgroundColor: "hsl(var(--background))",
                          //     borderColor: "hsl(var(--border))",
                          //     "&:hover": {
                          //       borderColor: "hsl(var(--border))",
                          //     },
                          //   }),
                          //   menu: (base) => ({
                          //     ...base,
                          //     backgroundColor: "hsl(var(--background))",
                          //     border: "1px solid hsl(var(--border))",
                          //   }),
                          //   option: (base, state) => ({
                          //     ...base,
                          //     backgroundColor: state.isFocused
                          //       ? "hsl(var(--accent))"
                          //       : "hsl(var(--background))",
                          //     color: "hsl(var(--foreground))",
                          //     cursor: "pointer",
                          //     "&:hover": {
                          //       backgroundColor: "hsl(var(--accent))",
                          //     },
                          //   }),
                          //   multiValue: (base) => ({
                          //     ...base,
                          //     backgroundColor: "hsl(var(--secondary))",
                          //   }),
                          //   multiValueLabel: (base) => ({
                          //     ...base,
                          //     color: "hsl(var(--secondary-foreground))",
                          //   }),
                          //   multiValueRemove: (base) => ({
                          //     ...base,
                          //     color: "hsl(var(--secondary-foreground))",
                          //     "&:hover": {
                          //       backgroundColor: "hsl(var(--destructive))",
                          //       color: "hsl(var(--destructive-foreground))",
                          //     },
                          //   }),
                          //   input: (base) => ({
                          //     ...base,
                          //     color: "hsl(var(--foreground))",
                          //   }),
                          //   placeholder: (base) => ({
                          //     ...base,
                          //     color: "hsl(var(--muted-foreground))",
                          //   }),
                          // }}
                        />
                        <FormDescription>
                          {t("appointments.edit.departmentsDescription")}
                        </FormDescription>
                        <FormMessage />
                      </FormItem>
                    );
                  }}
                />
              </If>

              <FormField
                control={form.control}
                name="timestamp"
                render={({ field }) => (
                  <FormItem className="flex flex-col">
                    <FormLabel>
                      {t("appointments.edit.dateTime", {
                        time: formatDate(new Date(), "PPP HH:mm"),
                      })}
                    </FormLabel>
                    <Popover>
                      <PopoverTrigger asChild>
                        <FormControl>
                          <Button
                            variant="outline"
                            className={cn(
                              "w-full pl-3 text-left font-normal",
                              !field.value && "text-muted-foreground",
                            )}
                          >
                            {field.value ? (
                              formatDate(new Date(field.value), "PPP HH:mm")
                            ) : (
                              <span>{t("appointments.edit.pickDateTime")}</span>
                            )}
                            <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                          </Button>
                        </FormControl>
                      </PopoverTrigger>
                      <PopoverContent className="w-auto p-0" align="start">
                        <Calendar
                          mode="single"
                          selected={new Date(field.value)}
                          onSelect={(date) => {
                            if (date) {
                              const currentDate = new Date(field.value);
                              date.setHours(currentDate.getHours());
                              date.setMinutes(currentDate.getMinutes());
                              field.onChange(date);
                            }
                          }}
                          initialFocus
                        />
                        <div className="p-3 border-t border-border">
                          <Input
                            type="time"
                            value={formatDate(new Date(field.value), "HH:mm")}
                            onChange={(e) => {
                              const [hours, minutes] = e.target.value
                                .split(":")
                                .map(Number);
                              const date = new Date(field.value);
                              date.setHours(hours);
                              date.setMinutes(minutes);
                              field.onChange(date);
                            }}
                          />
                        </div>
                      </PopoverContent>
                    </Popover>
                    <If show={form.watch("is_walk_in")}>
                      <FormDescription>
                        {t("appointments.edit.walkInSchedule")}
                        <FormMessage />
                      </FormDescription>
                    </If>
                  </FormItem>
                )}
              />

              <FormField
                control={form.control}
                name="duration"
                render={({ field }) => (
                  <SelectInput
                    data={durationValues.map((option) => ({
                      label: t(option.labelKey),
                      value: option.value.toString(),
                    }))}
                    value={field.value.toString()}
                    onChange={(value) => field.onChange(Number(value))}
                    placeholder={t("appointments.edit.durationPlaceholder")}
                    className="w-full"
                    label={t("appointments.edit.duration")}
                  />
                )}
              />

              <FormField
                control={form.control}
                name="reason"
                render={({ field }) => (
                  <SelectInput
                    label={t("appointments.edit.reason")}
                    data={reasonValues.map((option) => ({
                      label: t(option.labelKey),
                      value: option.value,
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder={t("appointments.edit.reasonPlaceholder")}
                    className="w-full"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="status"
                render={({ field }) => (
                  <SelectInput
                    label={t("appointments.edit.status")}
                    data={statusValues.map((option) => ({
                      label: t(option.labelKey),
                      value: option.value,
                    }))}
                    value={field.value || ""}
                    onChange={field.onChange}
                    placeholder={t("appointments.edit.statusPlaceholder")}
                    className="w-full"
                  />
                )}
              />

              <FormField
                control={form.control}
                name="notes"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>{t("appointments.edit.notes")}</FormLabel>
                    <FormControl>
                      <Textarea
                        placeholder={t("appointments.edit.notesPlaceholder")}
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
                  onClick={() => navigate({ to: "/app/appointments" })}
                >
                  {t("common.buttons.cancel")}
                </Button>
                <Button type="submit" disabled={submitting}>
                  {submitting
                    ? t("appointments.edit.saving")
                    : isEditing
                      ? t("appointments.edit.update")
                      : t("appointments.edit.create")}
                </Button>
              </div>
            </form>
          </Form>
        </div>
      </div>
    </div>
  );
}
