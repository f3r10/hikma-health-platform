import { SelectInput } from "@/components/select-input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { getAllAppointmentsWithDetails } from "@/lib/server-functions/appointments";
import { toggleAppointmentStatus } from "@/lib/server-functions/appointments";
import { getCurrentUser } from "@/lib/server-functions/auth";
import { parseCivilDate } from "@/lib/utils";
import ClinicDepartment from "@/models/clinic-department";
import { Logger } from "@hikmahealth/js-utils";
import { createFileRoute } from "@tanstack/react-router";
import { useRouter } from "@tanstack/react-router";
import truncate from "lodash/truncate";
import { toast } from "sonner";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

export const Route = createFileRoute("/app/appointments/")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async () => {
    const appointments = await getAllAppointmentsWithDetails();

    // Get all unique department IDs from appointments
    const departmentIds = new Set<string>();
    appointments.forEach((appt) => {
      if (appt?.appointment?.departments) {
        appt.appointment.departments.forEach((dept: any) => {
          departmentIds.add(dept.id);
        });
      }
    });

    // Fetch department details
    const departmentMap = new Map<string, string>();
    for (const deptId of departmentIds) {
      try {
        const dept = await ClinicDepartment.API.getById(deptId);
        if (dept) {
          departmentMap.set(deptId, dept.name);
        }
      } catch {
        Logger.error(`Failed to fetch department ${deptId}`);
      }
    }

    return {
      appointments,
      currentUser: await getCurrentUser(),
      departmentNames: Object.fromEntries(departmentMap),
    };
  },
});

// TODO: Support pagination and search

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const { appointments, departmentNames } = Route.useLoaderData();
  const router = useRouter();

  const departmentStatusLabel = (status: string) => {
    switch (status) {
      case "pending":
        return t("appointments.status.pending");
      case "in_progress":
        return t("appointments.status.inProgress");
      case "completed":
        return t("appointments.status.completed");
      case "cancelled":
        return t("appointments.status.cancelled");
      case "checked_in":
        return t("appointments.status.checkedIn");
      default:
        return status.replace("_", " ");
    }
  };

  // The DOB is a civil date, so it is parsed from local parts to match the
  // local getters below — see `parseCivilDate`.
  const calculateAge = (dateOfBirth: Date | string | null | undefined) => {
    const birthDate = parseCivilDate(dateOfBirth);
    if (!birthDate) return t("appointments.index.notAvailable");
    const today = new Date();
    let age = today.getFullYear() - birthDate.getFullYear();
    const monthDiff = today.getMonth() - birthDate.getMonth();

    if (
      monthDiff < 0 ||
      (monthDiff === 0 && today.getDate() < birthDate.getDate())
    ) {
      age--;
    }

    return age;
  };

  // Function to handle status change
  const handleStatusChange = (appointmentId: string, newStatus: string) => {
    toggleAppointmentStatus({ data: { id: appointmentId, status: newStatus } })
      .then(() => {
        toast.success(t("appointments.index.statusUpdated"));
        router.invalidate({ sync: true });
      })
      .catch((error: any) => {
        Logger.log({ error });
        toast.error(t("appointments.index.statusUpdateFailed"));
      });
  };

  return (
    <TooltipProvider>
      <div className="container py-6">
        <h1 className="text-2xl font-bold mb-6">
          {t("appointments.index.title")}
        </h1>

        <div className="rounded-md border overflow-hidden">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>
                    {t("appointments.index.columns.patientId")}
                  </TableHead>
                  <TableHead>{t("appointments.index.columns.type")}</TableHead>
                  <TableHead>{t("appointments.index.columns.time")}</TableHead>
                  <TableHead>
                    {t("appointments.index.columns.givenName")}
                  </TableHead>
                  <TableHead>
                    {t("appointments.index.columns.lastName")}
                  </TableHead>
                  <TableHead>{t("appointments.index.columns.age")}</TableHead>
                  <TableHead>
                    {t("appointments.index.columns.clinic")}
                  </TableHead>
                  <TableHead>
                    {t("appointments.index.columns.provider")}
                  </TableHead>
                  <TableHead>
                    {t("appointments.index.columns.departments")}
                  </TableHead>
                  <TableHead>
                    {t("appointments.index.columns.duration")}
                  </TableHead>
                  <TableHead>{t("appointments.index.columns.notes")}</TableHead>
                  <TableHead>
                    {t("appointments.index.columns.status")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {appointments.map((appt) => (
                  <TableRow key={appt?.appointment?.id}>
                    <TableCell title={appt?.patient?.id}>
                      {truncate(appt?.patient?.id, { length: 12 })}
                    </TableCell>
                    <TableCell>
                      {appt?.appointment?.is_walk_in ? (
                        <Badge variant="secondary">
                          {t("appointments.walkIn")}
                        </Badge>
                      ) : (
                        <Badge variant="outline">
                          {t("appointments.index.scheduled")}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      {appt?.appointment?.timestamp ? (
                        <div className="text-sm">
                          <div className="font-medium">
                            {formatDate(appt.appointment.timestamp, "P")}
                          </div>
                          <div className="text-muted-foreground">
                            {formatDate(appt.appointment.timestamp, "p")}
                          </div>
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                    <TableCell>{appt?.patient?.given_name}</TableCell>
                    <TableCell>{appt?.patient?.surname}</TableCell>
                    <TableCell>
                      {calculateAge(appt?.patient?.date_of_birth)}
                    </TableCell>
                    <TableCell>{appt?.clinic?.name}</TableCell>
                    <TableCell>{appt?.provider?.name || ""}</TableCell>
                    <TableCell>
                      {appt?.appointment?.departments &&
                      appt?.appointment?.departments.length > 0 ? (
                        <div className="flex flex-col gap-1">
                          {appt.appointment.departments.map((dept: any) => {
                            const deptName = String(
                              departmentNames[dept.id] ||
                                t("appointments.index.deptFallback", {
                                  id: dept.id.substring(0, 8),
                                }),
                            );
                            const statusIcon =
                              dept.status === "completed"
                                ? "✓"
                                : dept.status === "in_progress"
                                  ? "⏳"
                                  : "○";

                            return (
                              <Tooltip key={dept.id}>
                                <TooltipTrigger asChild>
                                  <Badge
                                    variant={
                                      dept.status === "completed"
                                        ? "default"
                                        : dept.status === "in_progress"
                                          ? "secondary"
                                          : "outline"
                                    }
                                    className="text-xs cursor-help"
                                  >
                                    {statusIcon} {deptName}
                                  </Badge>
                                </TooltipTrigger>
                                <TooltipContent side="top" className="max-w-xs">
                                  <div className="space-y-1 text-xs">
                                    <p className="font-semibold">{deptName}</p>
                                    <p>
                                      {t("appointments.index.deptStatus", {
                                        status: departmentStatusLabel(
                                          dept.status,
                                        ),
                                      })}
                                    </p>
                                    {dept.seen_at && (
                                      <p>
                                        {t("appointments.index.seenAt", {
                                          when: formatDate(dept.seen_at, "Pp"),
                                        })}
                                      </p>
                                    )}
                                    {dept.seen_by && (
                                      <p>
                                        {t("appointments.index.seenBy", {
                                          name: String(dept.seen_by),
                                        })}
                                      </p>
                                    )}
                                  </div>
                                </TooltipContent>
                              </Tooltip>
                            );
                          })}
                        </div>
                      ) : (
                        <span className="text-muted-foreground text-xs">
                          {t("appointments.index.noDepartments")}
                        </span>
                      )}
                    </TableCell>
                    <TableCell>{appt?.appointment?.duration}</TableCell>
                    <TableCell className="max-w-[200px] truncate">
                      {appt?.appointment?.notes}
                    </TableCell>
                    <TableCell>
                      <SelectInput
                        value={appt?.appointment?.status}
                        placeholder={t("appointments.selectOption")}
                        data={[
                          {
                            label: t("appointments.status.pending"),
                            value: "pending",
                          },
                          {
                            label: t("appointments.status.confirmed"),
                            value: "confirmed",
                          },
                          {
                            label: t("appointments.status.cancelled"),
                            value: "cancelled",
                          },
                          {
                            label: t("appointments.status.completed"),
                            value: "completed",
                          },
                          {
                            label: t("appointments.status.checkedIn"),
                            value: "checked_in",
                          },
                        ]}
                        onChange={(value) =>
                          handleStatusChange(
                            appt?.appointment?.id,
                            value as string,
                          )
                        }
                      />
                      {/* <Select
                      defaultValue={appt?.appointment?.status}
                      onValueChange={(value) =>
                        handleStatusChange(appt?.appointment?.id, value)
                      }
                    >
                      <SelectTrigger className="w-[130px]">
                        <SelectValue placeholder="Status" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="pending">Pending</SelectItem>
                        <SelectItem value="confirmed">Confirmed</SelectItem>
                        <SelectItem value="cancelled">Cancelled</SelectItem>
                        <SelectItem value="completed">Completed</SelectItem>
                        <SelectItem value="checked_in">Checked In</SelectItem>
                      </SelectContent>
                    </Select> */}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      </div>
    </TooltipProvider>
  );
}
