import { Button } from "@/components/ui/button";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { Result } from "@/lib/result";
import { logAdminAudit } from "@/lib/server-functions/audit";
import { getAllClinics } from "@/lib/server-functions/clinics";
import { superAdminMiddleware } from "@/middleware/auth";
import Clinic from "@/models/clinic";
import { Logger } from "@hikmahealth/js-utils";
import {
  createFileRoute,
  useNavigate,
  useRouter,
} from "@tanstack/react-router";
import { Link } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import {
  LucideArchive,
  LucideEdit,
  LucideTrash,
  LucideView,
} from "lucide-react";
import { toast } from "sonner";
import { requireAdminRoute } from "@/lib/auth/web-route-guards";

const deleteClinic = createServerFn({ method: "POST" })
  .validator((data: { id: string }) => data)
  .middleware([superAdminMiddleware])
  .handler(async ({ data, context }) => {
    await Clinic.softDelete(data.id);
    await logAdminAudit(context.userId, {
      actionType: "SOFT_DELETE",
      tableName: "clinics",
      rowId: data.id,
      changes: {},
    });
  });

export const archiveClinic = createServerFn({ method: "POST" })
  .validator((data: { id: string; isArchived: boolean }) => data)
  .middleware([superAdminMiddleware])
  .handler(async ({ data, context }) => {
    await Clinic.API.setArchivedStatus(data.id, data.isArchived);
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "clinics",
      rowId: data.id,
      changes: { is_archived: { new: data.isArchived } },
    });
  });

export const Route = createFileRoute("/app/clinics/")({
  beforeLoad: requireAdminRoute,
  component: RouteComponent,
  loader: async () => {
    const clinics = Result.getOrElse(await getAllClinics(), []);
    return { clinics };
  },
});

function RouteComponent() {
  const { t } = useAppTranslation();
  const { clinics } = Route.useLoaderData();
  const navigate = useNavigate();
  const router = useRouter();

  const handleEdit = (id: string) => {
    navigate({ to: `/app/clinics/edit/${id}` });
  };

  const handleOpen = (id: string) => {
    navigate({ to: `/app/clinics/${id}` });
  };

  const handleDelete = (id: string) => {
    return;
    if (!window.confirm(t("clinics.list.deleteConfirm"))) {
      return;
    }

    deleteClinic({ data: { id } })
      .catch((error: any) => {
        Logger.error(error);
        toast.error(error.message);
      })
      .then(() => {
        toast.success(t("clinics.list.deleted"));
        router.invalidate({ sync: true });
      });
  };

  const handleArchive = (id: string) => {
    const usersCount =
      clinics.find((clinic) => clinic.id === id)?.users?.length || 0;
    if (usersCount > 0) {
      toast.error(t("clinics.list.archiveBlocked"));
      return;
    }
    if (!window.confirm(t("clinics.list.archiveConfirm"))) {
      return;
    }

    archiveClinic({ data: { id, isArchived: true } })
      .catch((error: any) => {
        Logger.error({ error });
        toast.error(error.message);
      })
      .then(() => {
        toast.success(t("clinics.list.archived"));
        router.invalidate({ sync: true });
      });
  };

  return (
    <div className="container py-6">
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold">{t("clinics.list.title")}</h1>
        <Button asChild>
          <Link to="/app/clinics/edit/$" params={{ _splat: "new" }}>
            {t("clinics.list.add")}
          </Link>
        </Button>
      </div>
      <div className="rounded-md border">
        <Table>
          <TableHeader>
            <TableRow>
              {/*562367a0-7101-15et-94a6-f558757a6785*/}
              <TableHead>{t("clinics.list.name")}</TableHead>
              <TableHead>{t("clinics.list.users")}</TableHead>
              <TableHead>{t("clinics.list.actions")}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {clinics?.map((clinic) => (
              <TableRow key={clinic.id} className="py-2">
                <TableCell>{clinic.name}</TableCell>
                <TableCell align="center">
                  {clinic?.users?.length || 0}
                </TableCell>
                <TableCell className="flex gap-4">
                  <Button
                    variant="outline"
                    onClick={() => handleOpen(clinic.id)}
                  >
                    <LucideView className="mr-2" />
                    {t("clinics.list.open")}
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => handleEdit(clinic.id)}
                  >
                    <LucideEdit className="mr-2" />
                    {t("common.buttons.edit")}
                  </Button>
                  {/* DELETE IS NOT ALLOWED */}
                  {/*<Button
                    variant="outline"
                    className="text-red-500"
                    onClick={() => handleDelete(clinic.id)}
                  >
                    <LucideTrash className="mr-2" />
                    Delete
                  </Button>*/}
                  <Button
                    variant="outline"
                    className="text-red-500"
                    onClick={() => handleArchive(clinic.id)}
                  >
                    <LucideArchive className="mr-2" />
                    {t("clinics.list.archive")}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}
