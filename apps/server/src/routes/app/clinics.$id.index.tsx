import If from "@/components/if";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAppTranslation } from "@/i18n/use-app-translation";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  createDepartment,
  deleteDepartment,
  getClinicById,
  seedPrasDepartmentsForClinic,
  toggleDepartmentCapability,
} from "@/lib/server-functions/clinics";
import type Clinic from "@/models/clinic";
import type ClinicDepartment from "@/models/clinic-department";
import { Logger } from "@hikmahealth/js-utils";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { Option } from "effect";
import {
  Archive,
  ArrowLeft,
  Calendar,
  Clock,
  Edit,
  Trash2,
} from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

export const Route = createFileRoute("/app/clinics/$id/")({
  beforeLoad: requireAdminRoute,
  loader: async ({ params }) => {
    // Extract the clinic ID from the splat parameter
    const clinicId = params.id;
    if (!clinicId) {
      throw new Error("Clinic ID is required");
    }

    const result = await getClinicById({ data: { id: clinicId } });
    if (!result.ok) {
      throw new Error(result.error.message);
    }

    const { clinic, departments } = result.data;

    return { clinic, departments };
  },
  component: RouteComponent,
  errorComponent: ErrorComponent,
  pendingComponent: LoadingComponent,
});

function LoadingComponent() {
  return (
    <div className="container mx-auto p-6">
      <div className="animate-pulse">
        <div className="h-8 bg-gray-200 rounded w-1/4 mb-6"></div>
        <Card>
          <CardHeader>
            <div className="h-6 bg-gray-200 rounded w-1/3 mb-2"></div>
            <div className="h-4 bg-gray-200 rounded w-1/2"></div>
          </CardHeader>
          <CardContent>
            <div className="space-y-3">
              <div className="h-4 bg-gray-200 rounded"></div>
              <div className="h-4 bg-gray-200 rounded"></div>
              <div className="h-4 bg-gray-200 rounded"></div>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

// Department Registration Form Component
interface ClinicRegistrationFormProps {
  formData: {
    name: string;
    code: string;
    description: string;
    can_perform_labs: boolean;
    can_dispense_medications: boolean;
  };
  setFormData: React.Dispatch<
    React.SetStateAction<{
      name: string;
      code: string;
      description: string;
      can_perform_labs: boolean;
      can_dispense_medications: boolean;
    }>
  >;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
  isSubmitting: boolean;
}

function ClinicRegistrationForm({
  formData,
  setFormData,
  onSubmit,
  onCancel,
  isSubmitting,
}: ClinicRegistrationFormProps) {
  const { t } = useAppTranslation();
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div>
        <Label htmlFor="department-name">
          {t("clinics.detail.name")} <span className="text-red-500">*</span>
        </Label>
        <Input
          id="department-name"
          type="text"
          placeholder={t("clinics.detail.namePlaceholder")}
          value={formData.name}
          onChange={(e) =>
            setFormData({
              ...formData,
              name: e.target.value,
            })
          }
          required
          disabled={isSubmitting}
        />
      </div>

      <div>
        <Label htmlFor="department-code">{t("clinics.detail.codeLabel")}</Label>
        <Input
          id="department-code"
          type="text"
          placeholder={t("clinics.detail.codePlaceholder")}
          value={formData.code}
          onChange={(e) =>
            setFormData({
              ...formData,
              code: e.target.value,
            })
          }
          disabled={isSubmitting}
        />
      </div>

      <div>
        <Label htmlFor="department-description">
          {t("clinics.detail.descriptionLabel")}
        </Label>
        <Textarea
          id="department-description"
          placeholder={t("clinics.detail.descriptionPlaceholder")}
          value={formData.description}
          onChange={(e) =>
            setFormData({
              ...formData,
              description: e.target.value,
            })
          }
          disabled={isSubmitting}
          rows={3}
        />
      </div>

      <div className="flex flex-col gap-2">
        <Checkbox
          label={t("clinics.detail.dispenseMedications")}
          checked={formData.can_dispense_medications}
          onCheckedChange={(checked) =>
            setFormData({
              ...formData,
              can_dispense_medications: checked as boolean,
            })
          }
          disabled={isSubmitting}
        />

        <Checkbox
          label={t("clinics.detail.performLabTests")}
          checked={formData.can_perform_labs}
          onCheckedChange={(checked) =>
            setFormData({
              ...formData,
              can_perform_labs: checked as boolean,
            })
          }
          disabled={isSubmitting}
        />
      </div>

      <div className="flex gap-2">
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? t("clinics.detail.creating")
            : t("clinics.detail.createDepartment")}
        </Button>
        <Button
          type="button"
          variant="outline"
          onClick={onCancel}
          disabled={isSubmitting}
        >
          {t("common.buttons.cancel")}
        </Button>
      </div>
    </form>
  );
}

function ErrorComponent({ error }: { error: Error }) {
  const { t } = useAppTranslation();
  const description =
    error.message === "Clinic ID is required"
      ? t("clinics.detail.idRequired")
      : error.message || t("clinics.detail.loadError");
  return (
    <div className="container mx-auto p-6">
      <Card className="border-red-200 bg-red-50">
        <CardHeader>
          <CardTitle className="text-red-900">
            {t("clinics.detail.loadTitle")}
          </CardTitle>
          <CardDescription className="text-red-700">
            {description}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Link to="/app/clinics">
            <Button variant="outline" className="gap-2">
              <ArrowLeft className="h-4 w-4" />
              {t("clinics.detail.back")}
            </Button>
          </Link>
        </CardContent>
      </Card>
    </div>
  );
}

function RouteComponent() {
  const { t, formatDate } = useAppTranslation();
  const { clinic, departments } = Route.useLoaderData();
  const navigate = Route.useNavigate();
  const route = useRouter();

  const [departmentSectionState, setDepartmentSectionState] = useState<
    "view" | "edit"
  >("view");
  const [departmentFormData, setDepartmentFormData] = useState({
    name: "",
    code: "",
    description: "",
    can_perform_labs: false,
    can_dispense_medications: false,
  });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSeedingDepartments, setIsSeedingDepartments] = useState(false);
  const [departmentToRemove, setDepartmentToRemove] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [isRemovingDepartment, setIsRemovingDepartment] = useState(false);

  const formatClinicTimestamp = (date: Date | string | null | undefined) => {
    if (!date) return t("clinics.detail.notAvailable");
    const formatted = formatDate(date, "PPP p");
    return formatted === "—" ? t("clinics.detail.invalidDate") : formatted;
  };

  const handleEditClinic = () => {
    navigate({ to: `/app/clinics/edit/${clinic.id}` });
  };

  const handleToggleCapability = async (
    clinicId: string,
    departmentId: string,
    capability: ClinicDepartment.DepartmentCapability,
  ) => {
    const toastId = toast.loading(t("clinics.detail.toggling"));
    try {
      await toggleDepartmentCapability({
        data: { clinicId, departmentId, capability },
      });

      route.invalidate({ sync: true });
    } catch (error) {
      Logger.error(error);
      alert(t("clinics.detail.toggleFailed"));
    } finally {
      toast.dismiss(toastId);
    }
  };

  const handleCreateDepartment = async (e: React.FormEvent) => {
    e.preventDefault();

    if (!departmentFormData.name.trim()) {
      alert(t("clinics.detail.nameRequired"));
      return;
    }

    setIsSubmitting(true);
    try {
      const result = await createDepartment({
        data: {
          clinicId: clinic.id,
          name: departmentFormData.name,
          code: departmentFormData.code || "",
          description: departmentFormData.description || "",
          can_perform_labs: departmentFormData.can_perform_labs,
          can_dispense_medications: departmentFormData.can_dispense_medications,
        },
      });

      if (result.success) {
        // Reset form and refresh the page to show new department
        setDepartmentFormData({
          name: "",
          code: "",
          description: "",
          can_perform_labs: false,
          can_dispense_medications: false,
        });
        setDepartmentSectionState("view");
        navigate({ to: ".", replace: true });
      }
    } catch (error) {
      Logger.error({ msg: "Failed to create department:", error });
      const code = error instanceof Error ? error.message : "";
      alert(
        code === "code_taken"
          ? t("clinics.detail.codeTaken")
          : t("clinics.detail.createFailed"),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleRemoveDepartment = async () => {
    if (!departmentToRemove) return;
    setIsRemovingDepartment(true);
    const toastId = toast.loading(t("clinics.detail.removing"));
    try {
      await deleteDepartment({
        data: {
          clinicId: clinic.id,
          departmentId: departmentToRemove.id,
        },
      });
      toast.success(
        t("clinics.detail.removed", { name: departmentToRemove.name }),
        { id: toastId },
      );
      setDepartmentToRemove(null);
      route.invalidate({ sync: true });
    } catch (error) {
      Logger.error({ msg: "Failed to remove department:", error });
      toast.error(t("clinics.detail.removeFailed"), { id: toastId });
    } finally {
      setIsRemovingDepartment(false);
    }
  };

  const handleSeedPrasDepartments = async () => {
    setIsSeedingDepartments(true);
    const toastId = toast.loading(t("clinics.detail.pras.adding"));
    try {
      const result = await seedPrasDepartmentsForClinic({
        data: { clinicId: clinic.id },
      });
      toast.success(
        t("clinics.detail.pras.ready", {
          created: result.created.length,
          updated: result.updated.length,
          restored: result.revived.length,
        }),
        { id: toastId },
      );
      route.invalidate({ sync: true });
    } catch (error) {
      Logger.error({ msg: "Failed to add PRAS areas:", error });
      toast.error(t("clinics.detail.pras.failed"), { id: toastId });
    } finally {
      setIsSeedingDepartments(false);
    }
  };

  return (
    <div className="container mx-auto p-6 space-y-6">
      {/* Header with navigation */}
      <div className="flex items-center justify-between mb-6">
        <div className="flex items-center gap-4">
          <h1 className="text-3xl font-bold">{t("clinics.detail.title")}</h1>
        </div>
        <div className="flex gap-2">
          <Button
            onClick={handleEditClinic}
            variant="outline"
            className="gap-2"
          >
            <Edit className="h-4 w-4" />
            {t("common.buttons.edit")}
          </Button>
        </div>
      </div>

      {/* Main clinic information card */}
      <Card className="mb-6">
        <CardHeader>
          <div className="flex items-start justify-between">
            <div>
              <CardTitle className="text-2xl">
                {clinic.name || t("clinics.detail.unnamed")}
              </CardTitle>
              <CardDescription className="mt-1">
                {t("clinics.detail.id")}{" "}
                <code className="text-xs bg-gray-100 px-2 py-1 rounded">
                  {clinic.id}
                </code>
              </CardDescription>
            </div>
            <div className="flex gap-2">
              {clinic.is_archived && (
                <Badge variant="secondary" className="gap-1">
                  <Archive className="h-3 w-3" />
                  {t("clinics.detail.archived")}
                </Badge>
              )}
              {clinic.is_deleted && (
                <Badge variant="destructive" className="gap-1">
                  <Trash2 className="h-3 w-3" />
                  {t("clinics.detail.deleted")}
                </Badge>
              )}
              {!clinic.is_archived && !clinic.is_deleted && (
                <Badge variant="default" className="bg-green-600">
                  {t("clinics.detail.active")}
                </Badge>
              )}
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {/* Timestamps section */}
            <div className="border-t pt-4">
              <h3 className="font-semibold mb-3">
                {t("clinics.detail.timestamps")}
              </h3>
              <div className="grid gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-gray-500" />
                  <span className="text-gray-600">
                    {t("clinics.detail.created")}
                  </span>
                  <span className="font-medium">
                    {formatClinicTimestamp(clinic.created_at)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="h-4 w-4 text-gray-500" />
                  <span className="text-gray-600">
                    {t("clinics.detail.updated")}
                  </span>
                  <span className="font-medium">
                    {formatClinicTimestamp(clinic.updated_at)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Clock className="h-4 w-4 text-gray-500" />
                  <span className="text-gray-600">
                    {t("clinics.detail.lastModified")}
                  </span>
                  <span className="font-medium">
                    {formatClinicTimestamp(clinic.last_modified)}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-sm">
                  <Calendar className="h-4 w-4 text-gray-500" />
                  <span className="text-gray-600">
                    {t("clinics.detail.serverCreated")}
                  </span>
                  <span className="font-medium">
                    {formatClinicTimestamp(clinic.server_created_at)}
                  </span>
                </div>
                {clinic.deleted_at && (
                  <div className="flex items-center gap-2 text-sm sm:col-span-2">
                    <Trash2 className="h-4 w-4 text-red-500" />
                    <span className="text-gray-600">
                      {t("clinics.detail.deletedAt")}
                    </span>
                    <span className="font-medium text-red-600">
                      {formatClinicTimestamp(clinic.deleted_at)}
                    </span>
                  </div>
                )}
              </div>
            </div>

            {/* Additional information */}
            <div className="border-t pt-4">
              <h3 className="font-semibold mb-3">
                {t("clinics.detail.additional")}
              </h3>
              <div className="bg-gray-50 rounded-lg p-4 space-y-2">
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">
                    {t("clinics.detail.status")}
                  </span>
                  <span className="font-medium">
                    {clinic.is_deleted
                      ? t("clinics.detail.deleted")
                      : clinic.is_archived
                        ? t("clinics.detail.archived")
                        : t("clinics.detail.active")}
                  </span>
                </div>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-gray-600">
                    {t("clinics.detail.clinicName")}
                  </span>
                  <span className="font-medium">
                    {clinic.name || t("clinics.detail.notSpecified")}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Clinic Departments Information Card */}
      <Card className="mb-6">
        <CardHeader>
          <CardTitle>{t("clinics.detail.departmentsTitle")}</CardTitle>
          <CardDescription>
            {t("clinics.detail.departmentsDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-4">
              {departments.map((department) => (
                <div
                  key={department.id}
                  className="border rounded-lg p-4 hover:bg-gray-50 transition-colors"
                >
                  <div className="flex items-start justify-between">
                    <div className="space-y-1">
                      <h4 className="font-medium text-sm">{department.name}</h4>
                      {department.code && (
                        <p className="text-xs text-gray-500">
                          {t("clinics.detail.code", { code: department.code })}
                        </p>
                      )}
                      {department.description && (
                        <p className="text-sm text-gray-600 mt-2">
                          {department.description}
                        </p>
                      )}

                      {/*Manage what the clinic can do directly here*/}

                      <div className="space-y-2">
                        <p className="text-sm text-gray-600 mt-2">
                          {t("clinics.detail.capabilities")}
                        </p>
                        <Checkbox
                          label={t("clinics.detail.dispenseMedications")}
                          size="sm"
                          checked={department.can_dispense_medications}
                          onCheckedChange={() =>
                            handleToggleCapability(
                              department.clinic_id,
                              department.id,
                              "can_dispense_medications",
                            )
                          }
                        />

                        <Checkbox
                          label={t("clinics.detail.performLabs")}
                          size="sm"
                          checked={department.can_perform_labs}
                          onCheckedChange={() =>
                            handleToggleCapability(
                              department.clinic_id,
                              department.id,
                              "can_perform_labs",
                            )
                          }
                        />
                      </div>
                    </div>
                    <div className="flex flex-col items-end gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() =>
                          setDepartmentToRemove({
                            id: department.id,
                            name: department.name,
                          })
                        }
                      >
                        {t("clinics.detail.remove")}
                      </Button>
                      <div className="flex gap-2">
                        {department.can_dispense_medications && (
                          <Badge variant="secondary" className="text-xs">
                            {t("clinics.detail.dispenseMedications")}
                          </Badge>
                        )}
                        {department.can_perform_labs && (
                          <Badge variant="secondary" className="text-xs">
                            {t("clinics.detail.doLabTests")}
                          </Badge>
                        )}
                      </div>
                    </div>
                  </div>
                </div>
              ))}
              {departments.length === 0 && (
                <div className="text-gray-500">
                  {t("clinics.detail.noDepartments")}
                </div>
              )}
            </div>

            {/* New Department Form section */}
            <If show={departmentSectionState === "edit"}>
              <div className="border-t pt-4">
                <h3 className="font-semibold mb-3">
                  {t("clinics.detail.newDepartment")}
                </h3>
                {/* CREATE THE MINIMAL FORM HERE */}
                <ClinicRegistrationForm
                  formData={departmentFormData}
                  setFormData={setDepartmentFormData}
                  onSubmit={handleCreateDepartment}
                  onCancel={() => {
                    setDepartmentSectionState("view");
                    setDepartmentFormData({
                      name: "",
                      code: "",
                      description: "",
                      can_perform_labs: false,
                      can_dispense_medications: false,
                    });
                  }}
                  isSubmitting={isSubmitting}
                />
              </div>
            </If>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={handleSeedPrasDepartments}
                disabled={isSeedingDepartments}
              >
                {isSeedingDepartments
                  ? t("clinics.detail.pras.adding")
                  : t("clinics.detail.pras.add")}
              </Button>
              <If show={departmentSectionState === "view"}>
                <Button
                  onClick={() =>
                    departmentSectionState === "view"
                      ? setDepartmentSectionState("edit")
                      : setDepartmentSectionState("view")
                  }
                  variant="outline"
                >
                  {t("clinics.detail.addDepartment")}
                </Button>
              </If>
            </div>
            <p className="text-sm text-gray-600">
              {t("clinics.detail.pras.help")}
            </p>
          </div>
        </CardContent>
      </Card>

      <Dialog
        open={departmentToRemove !== null}
        onOpenChange={(open) => {
          if (!open && !isRemovingDepartment) setDepartmentToRemove(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("clinics.detail.removeConfirmTitle")}</DialogTitle>
            <DialogDescription>
              {t("clinics.detail.removeConfirm", {
                name: departmentToRemove?.name ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              disabled={isRemovingDepartment}
              onClick={() => setDepartmentToRemove(null)}
            >
              {t("common.buttons.cancel")}
            </Button>
            <Button
              type="button"
              variant="destructive"
              disabled={isRemovingDepartment}
              onClick={handleRemoveDepartment}
            >
              {isRemovingDepartment
                ? t("clinics.detail.removing")
                : t("clinics.detail.remove")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Action buttons */}
      <Card>
        <CardHeader>
          <CardTitle>{t("clinics.detail.actions")}</CardTitle>
          <CardDescription>
            {t("clinics.detail.actionsDescription")}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline">
              <Link to="/app/patients" search={{ clinicId: clinic.id }}>
                {t("clinics.detail.viewPatients")}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/app/users" search={{ clinicId: clinic.id }}>
                {t("clinics.detail.viewStaff")}
              </Link>
            </Button>
            {!clinic.is_archived && (
              <Button
                variant="outline"
                className="text-yellow-600 hover:text-yellow-700"
              >
                <Archive className="h-4 w-4 mr-2" />
                {t("clinics.detail.archive")}
              </Button>
            )}
            {clinic.is_archived && (
              <Button
                variant="outline"
                className="text-green-600 hover:text-green-700"
              >
                {t("clinics.detail.restore")}
              </Button>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
