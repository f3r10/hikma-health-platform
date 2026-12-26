import { createServerFn } from "@tanstack/react-start";
import Clinic from "@/models/clinic";
import User from "@/models/user";
import * as Sentry from "@sentry/tanstackstart-react";
import ClinicDepartment from "@/models/clinic-department";
import {
  adminMiddleware,
  permissionsMiddleware,
  superAdminMiddleware,
} from "@/middleware/auth";
import UserClinicPermissions from "@/models/user-clinic-permissions";
import { Result } from "@/lib/result";
import { Logger } from "@hikmahealth/js-utils";
import { logAdminAudit } from "@/lib/server-functions/audit";
import db from "@/db";
import {
  createOrReviveClinicDepartment,
  DepartmentSetupError,
  removeClinicDepartment,
} from "@/lib/clinic-departments";
import { seedPrasDepartments } from "@/lib/pras/seed";

export const getAllClinics = createServerFn({ method: "GET" })
  .middleware([permissionsMiddleware])
  .handler(async ({ context }) => {
    // Returns an error Result instead of throwing: this runs in the /app layout
    // loader, where a throw takes down every page rather than one widget.
    if (
      !context.userId ||
      (context.role !== User.ROLES.PROVIDER &&
        context.role !== User.ROLES.ADMIN &&
        context.role !== User.ROLES.SUPER_ADMIN)
    ) {
      return Result.err({
        _tag: "Unauthorized" as const,
        message: "Unauthorized: clinical role required",
      });
    }
    return Sentry.startSpan({ name: "Get all clinics" }, async () => {
      try {
        const clinics = await Clinic.getAll();
        return Result.ok(clinics);
      } catch (error) {
        Sentry.captureException(error);
        return Result.err({
          _tag: "ServerError" as const,
          message:
            error instanceof Error ? error.message : "Failed to fetch clinics",
        });
      }
    });
  });

export const getClinicById = createServerFn({
  method: "GET",
})
  .validator((data: { id: string }) => data)
  .middleware([adminMiddleware])
  .handler(async ({ data }) => {
    const clinicId = data.id;
    return await Sentry.startSpan({ name: "getClinicById" }, async () => {
      try {
        const clinic = await Clinic.getById(clinicId);
        const departments =
          await ClinicDepartment.API.getActiveByClinicId(clinicId);
        return Result.ok({
          clinic: clinic as Clinic.EncodedT,
          departments: departments as ClinicDepartment.EncodedT[],
        });
      } catch (error) {
        Sentry.captureException(error);
        Logger.error({ msg: "Error fetching clinic:", error });
        return Result.err({
          _tag: "ServerError" as const,
          message:
            error instanceof Error ? error.message : "Error fetching clinic",
        });
      }
    });
  });

export const createDepartment = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      name: string;
      code?: string;
      description?: string;
      can_dispense_medications: boolean;
      can_perform_labs: boolean;
    }) => data,
  )
  .middleware([superAdminMiddleware])
  .handler(async ({ data, context }) => {
    let written: { departmentId: string; revived: boolean };
    try {
      written = await createOrReviveClinicDepartment(db, {
        clinicId: data.clinicId,
        name: data.name,
        code: data.code || null,
        description: data.description || null,
        can_dispense_medications: data.can_dispense_medications,
        can_perform_labs: data.can_perform_labs,
      });
    } catch (error) {
      if (error instanceof DepartmentSetupError) {
        throw new Error(error.code);
      }
      throw error;
    }

    await logAdminAudit(context.userId, {
      actionType: written.revived ? "UPDATE" : "CREATE",
      tableName: "clinic_departments",
      rowId: written.departmentId,
      changes: {
        can_dispense_medications: data.can_dispense_medications,
        can_perform_labs: data.can_perform_labs,
        revived: written.revived,
      },
      metadata: { clinic_id: data.clinicId },
    });
    return {
      success: true,
      departmentId: written.departmentId,
      revived: written.revived,
    };
  });

export const seedPrasDepartmentsForClinic = createServerFn({ method: "POST" })
  .validator((data: { clinicId: string }) => data)
  .middleware([adminMiddleware])
  .handler(async ({ data, context }) => {
    const result = await seedPrasDepartments(db, data.clinicId);
    await logAdminAudit(context.userId, {
      actionType: result.created.length > 0 ? "CREATE" : "UPDATE",
      tableName: "clinic_departments",
      rowId: data.clinicId,
      changes: {
        created: result.created.map((row) => row.code),
        updated: result.updated.map((row) => row.code),
        revived: result.revived.map((row) => row.code),
      },
      metadata: { clinic_id: data.clinicId, source: "pras" },
    });
    return result;
  });

export const toggleDepartmentCapability = createServerFn({ method: "POST" })
  .validator(
    (data: {
      clinicId: string;
      departmentId: string;
      capability: ClinicDepartment.DepartmentCapability;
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
        message: "Unauthorized: admin role required",
        source: "toggleDepartmentCapability",
      });
    }

    await UserClinicPermissions.API.isAuthorizedWithClinic(
      data.clinicId,
      "is_clinic_admin",
    );
    const { departmentId, capability } = data;

    await ClinicDepartment.API.toggleCapability(departmentId, capability);
    await logAdminAudit(context.userId, {
      actionType: "UPDATE",
      tableName: "clinic_departments",
      rowId: departmentId,
      changes: { fields: [capability] },
      metadata: { clinic_id: data.clinicId },
    });
  });

export const deleteDepartment = createServerFn({ method: "POST" })
  .validator((data: { clinicId: string; departmentId: string }) => data)
  .middleware([adminMiddleware])
  .handler(async ({ data, context }) => {
    let removed: { departmentId: string; name: string };
    try {
      removed = await removeClinicDepartment(db, {
        clinicId: data.clinicId,
        departmentId: data.departmentId,
      });
    } catch (error) {
      if (error instanceof DepartmentSetupError) {
        throw new Error(error.code);
      }
      throw error;
    }

    await logAdminAudit(context.userId, {
      actionType: "SOFT_DELETE",
      tableName: "clinic_departments",
      rowId: removed.departmentId,
      changes: { is_deleted: { old: false, new: true } },
      metadata: { clinic_id: data.clinicId, name: removed.name },
    });
    return { success: true, departmentId: removed.departmentId };
  });
