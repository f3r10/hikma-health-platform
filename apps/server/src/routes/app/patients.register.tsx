import {
  PatientRegistrationFields,
  type RegistrationFieldView,
  buildRegistrationFieldView,
} from "@/components/form-builder/PatientRegistrationFields";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  ecuadorIdentityMessage,
  ecuadorPlaceMessage,
  withEcuadorAdminCopy,
} from "@/i18n/ecuador-admin";
import { useRegistrationContentLanguage } from "@/i18n/registration-language";
import { useAppTranslation } from "@/i18n/use-app-translation";
import { createServerCaller } from "@/integrations/trpc/router";
import { Result } from "@/lib/result";
import { getAllClinics } from "@/lib/server-functions/clinics";
import { getCurrentUser } from "@/lib/server-functions/auth";
import { civilDateFromLocalDate } from "@/lib/utils";
import { EcuadorIntakeForm } from "@/components/patient/EcuadorIntakeForm";
import { ecuadorProfileEnabled } from "@hikmahealth/ecuador";
import { clinicalMiddleware } from "@/middleware/auth";
import { isAdminWebRole } from "@/lib/auth/web-access";
import { requireClinicalRoute } from "@/lib/auth/web-route-guards";
import Language from "@/models/language";
import PatientRegistrationForm from "@/models/patient-registration-form";
import {
  BIRTH_PLACE_COLUMN,
  DOCUMENT_TYPE_COLUMN,
  RESIDENCE_PLACE_COLUMN,
} from "@hikmahealth/ecuador";
import {
  compileRules,
  computedCount,
  computedEntries,
  computedValuesEqual,
  type fieldWithRules,
  formatComputedValue,
  getComputed,
  hasComputed,
  pruneRulesForLiveFields,
  stabilizeComputedValues,
  type validationError,
} from "@hikmahealth/forms/Rules";
import { Logger } from "@hikmahealth/js-utils";
import { Link, createFileRoute, getRouteApi } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getCookie } from "@tanstack/react-start/server";
import type { TFunction } from "i18next";
import { useEffect, useMemo, useRef } from "react";
import { useForm, useWatch } from "react-hook-form";
import { v1 as uuidv1 } from "uuid";

type RegisterPatientInput = {
  patient: {
    id: string;
    given_name?: string | null;
    surname?: string | null;
    date_of_birth?: string | null;
    sex?: string | null;
    citizenship?: string | null;
    hometown?: string | null;
    phone?: string | null;
    camp?: string | null;
    government_id?: string | null;
    external_patient_id?: string | null;
    additional_data?: Record<string, any>;
    metadata?: Record<string, any>;
    photo_url?: string | null;
    primary_clinic_id?: string | null;
  };
  additional_attributes?: Array<{
    attribute_id: string;
    attribute: string;
    number_value?: number | null;
    string_value?: string | null;
    date_value?: string | null;
    boolean_value?: boolean | null;
    metadata?: Record<string, any>;
  }>;
};

export const createPatient = createServerFn({ method: "POST" })
  .validator((data: RegisterPatientInput) => data)
  .middleware([clinicalMiddleware])
  .handler(async ({ data }) => {
    const token = getCookie("token");
    if (!token) throw new Error("Unauthorized");

    const caller = createServerCaller({
      authHeader: `Bearer ${token}`,
    });

    const result = await caller.register_patient({
      patient: { ...data.patient },
      additional_attributes: data.additional_attributes,
    });

    return { patientId: result.patient_id };
  });

export const getAllPatientRegistrationForms = createServerFn({
  method: "GET",
})
  .middleware([clinicalMiddleware])
  .handler(async () => {
    return PatientRegistrationForm.getAll();
  });

/** Read on the server so a client-side navigation still sees HIKMA_ECUADOR_PROFILE. */
export const getEcuadorProfileFlag = createServerFn({ method: "GET" })
  .middleware([clinicalMiddleware])
  .handler(async () => ecuadorProfileEnabled());

export const Route = createFileRoute("/app/patients/register")({
  beforeLoad: requireClinicalRoute,
  validateSearch: (search: Record<string, unknown>) => ({
    from: search.from === "triage" ? ("triage" as const) : undefined,
    clinicId:
      typeof search.clinicId === "string" && search.clinicId.length > 0
        ? search.clinicId
        : undefined,
  }),
  component: RouteComponent,
  loader: async () => {
    const patientRegistrationForm = await getAllPatientRegistrationForms();
    const clinicsList = Result.getOrElse(await getAllClinics(), []);
    const user = await getCurrentUser();
    const userClinicId =
      user && typeof user.clinic_id === "string" ? user.clinic_id : null;
    return {
      patientRegistrationForm: patientRegistrationForm[0],
      clinicsList,
      ecuadorProfile: await getEcuadorProfileFlag(),
      userClinicId,
    };
  },
});

function formContentLanguageLabel(code: string, t: TFunction): string {
  if (code === "en") return t("common.language.en");
  if (code === "es") return t("patients.formLanguages.spanish");
  if (code === "ar") return t("patients.formLanguages.arabic");
  return code;
}

const appRoute = getRouteApi("/app");

function RouteComponent() {
  const { t } = useAppTranslation();
  const [lang, setLang] = useRegistrationContentLanguage();
  const { patientRegistrationForm, clinicsList, ecuadorProfile, userClinicId } =
    Route.useLoaderData();
  const { from, clinicId: searchClinicId } = Route.useSearch();
  const { currentUser } = appRoute.useLoaderData();
  const canAdminPatients = isAdminWebRole(currentUser?.role);
  const navigate = Route.useNavigate();

  const {
    formState,
    handleSubmit,
    register,
    watch,
    setValue,
    getValues,
    control,
  } = useForm({
    mode: "onSubmit",
  });

  // Static admin flags pre-filter; rule-driven visibility layers on top.
  const fields = useMemo(
    () =>
      (patientRegistrationForm?.fields ?? []).filter(
        (f) => f.visible && f.deleted !== true,
      ),
    [patientRegistrationForm?.fields],
  );

  // RHF keys by `field.column` (legacy), the engine by `field.id`. Translate
  // at the scope boundary so the engine contract matches mobile's.
  const watchedValues = useWatch({ control }) as
    | Record<string, unknown>
    | undefined;
  const valuesById = useMemo(() => {
    const out: Record<string, unknown> = {};
    for (const f of fields) {
      out[f.id] = watchedValues?.[f.column];
    }
    return out;
  }, [fields, watchedValues]);

  // The store hands out a fresh array on every edit, so this re-parses
  // whenever any rule slot changes.
  const evaluator = useMemo(() => {
    const ruleFields: fieldWithRules[] = fields.map((f) => ({
      id: f.id,
      required: f.required,
      visibleIf: f.visibleIf,
      requiredIf: f.requiredIf,
      validators: f.validators,
      computedValue: f.computedValue,
    }));
    // `fields` is already `visible && !deleted`, so its ids are the live set;
    // this drops rule references to fields that were filtered out.
    const liveFieldIds = ruleFields.map((f) => f.id);
    return compileRules(pruneRulesForLiveFields(ruleFields, liveFieldIds));
  }, [fields]);

  const ruleStabilization = useMemo(() => {
    const scope = PatientRegistrationForm.buildRuleScope({
      fields,
      values: valuesById,
      ctx: { now: new Date().toISOString(), language: lang },
    });
    return stabilizeComputedValues(evaluator, scope);
  }, [evaluator, fields, valuesById, lang]);
  const ruleEvaluation = ruleStabilization.evaluation;

  useEffect(() => {
    if (ruleStabilization.convergence === "cycle") {
      Logger.warn({
        msg: "computedValue cycle detected in patient registration form — writebacks suppressed",
      });
    }
  }, [ruleStabilization]);

  const errorsByFieldId = useMemo(() => {
    const m = new Map<string, validationError[]>();
    for (const e of ruleEvaluation.validationErrors) {
      const bucket = m.get(e.fieldId);
      if (bucket) bucket.push(e);
      else m.set(e.fieldId, [e]);
    }
    return m;
  }, [ruleEvaluation]);

  // Clear-on-hide. A new patient has no DB record to protect, so this clears
  // on every visible→hidden transition — no first-render baseline skip like
  // PatientRecordEditorScreen needs.
  const previouslyHiddenRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    const { nowHidden, newlyHidden } =
      PatientRegistrationForm.computeNewlyHidden({
        fields,
        evaluation: ruleEvaluation,
        previouslyHidden: previouslyHiddenRef.current,
      });
    for (const f of newlyHidden) {
      setValue(f.column, undefined as never, {
        shouldValidate: false,
        shouldDirty: false,
      });
    }
    previouslyHiddenRef.current = nowHidden;
  }, [ruleEvaluation, fields, setValue]);

  // Structural equality, so a rule returning a fresh array each eval
  // doesn't loop.
  useEffect(() => {
    if (computedCount(ruleEvaluation) === 0) return;
    for (const [fieldId, computed] of computedEntries(ruleEvaluation)) {
      const field = fields.find((f) => f.id === fieldId);
      if (!field) continue;
      const current = getValues(field.column);
      if (!computedValuesEqual(current, computed)) {
        setValue(field.column, computed as never, { shouldValidate: false });
      }
    }
  }, [ruleEvaluation, fields, setValue, getValues]);

  const onSubmit = async (data: any) => {
    // RHF's `required` covers statically-required fields; this covers
    // `requiredIf` and failed validators. One consolidated alert, because two
    // in sequence clobber each other on most browsers.
    const missingRequired = PatientRegistrationForm.getMissingRequiredFields({
      fields,
      values: valuesById,
      evaluation: ruleEvaluation,
    });
    const validatorErrors = ruleEvaluation.validationErrors;
    if (missingRequired.length > 0 || validatorErrors.length > 0) {
      const parts: string[] = [];
      if (missingRequired.length > 0) {
        parts.push(
          t("patients.registration.missingRequired", {
            fields: missingRequired.join(", "),
          }),
        );
      }
      if (validatorErrors.length > 0) {
        const messages = Array.from(
          new Set(validatorErrors.map((e) => e.message)),
        );
        parts.push(messages.join("\n"));
      }
      alert(parts.join("\n\n"));
      return;
    }

    const identityMessage = ecuadorIdentityMessage(
      t,
      data.document_type,
      data.government_id,
    );
    if (identityMessage) {
      alert(identityMessage);
      return;
    }
    for (const column of [BIRTH_PLACE_COLUMN, RESIDENCE_PLACE_COLUMN]) {
      const placeMessage = ecuadorPlaceMessage(t, data[column]);
      if (placeMessage) {
        alert(placeMessage);
        return;
      }
    }

    const patientId = uuidv1();

    const patient: RegisterPatientInput["patient"] = {
      id: patientId,
      given_name: data.given_name ?? null,
      surname: data.surname ?? null,
      // The picker hands us a Date built from local parts, so toISOString()
      // would move it to the previous day east of UTC — destroying the civil
      // date before the server ever sees it. Send "YYYY-MM-DD" instead.
      date_of_birth: civilDateFromLocalDate(data.date_of_birth),
      sex: data.sex ?? null,
      citizenship: data.citizenship ?? null,
      hometown: data.hometown ?? null,
      phone: data.phone ?? null,
      camp: data.camp ?? null,
      government_id: data.government_id ?? null,
      external_patient_id: data.external_patient_id ?? null,
      photo_url: data.photo_url ?? null,
      primary_clinic_id: data.primary_clinic_id ?? null,
      additional_data: data.additional_data || {},
      metadata: {},
    };

    const additional_attributes: NonNullable<
      RegisterPatientInput["additional_attributes"]
    > = [];

    patientRegistrationForm?.fields
      .filter((field) => field.deleted !== true && field.visible)
      // Clear-on-hide should already have wiped these, but submitting in the
      // same frame a field hides beats the effect.
      .filter((field) => ruleEvaluation.isVisible(field.id))
      .forEach((field) => {
        if (!field.baseField) {
          additional_attributes.push({
            attribute_id: field.id,
            attribute: field.column,
            number_value:
              field.fieldType === "number" ? Number(data[field.column]) : null,
            string_value: ["text", "select", "checkbox"].includes(
              field.fieldType,
            )
              ? String(data[field.column] ?? "")
              : null,
            date_value:
              field.fieldType === "date" && data[field.column]
                ? data[field.column] instanceof Date
                  ? data[field.column].toISOString()
                  : String(data[field.column])
                : null,
            boolean_value:
              field.fieldType === "boolean"
                ? Boolean(data[field.column])
                : null,
            metadata: {},
          });
        }
      });

    try {
      const result = await createPatient({
        data: { patient, additional_attributes },
      });
      navigate({ to: `/app/patients/${result.patientId}` });
    } catch (error) {
      Logger.error({ msg: "Failed to register patient:", error });
      alert(t("patients.registration.failed"));
    }
  };

  if (ecuadorProfile) {
    const clinicId =
      searchClinicId ??
      userClinicId ??
      (clinicsList[0] && typeof clinicsList[0].id === "string"
        ? clinicsList[0].id
        : null);
    return (
      <EcuadorIntakeForm
        clinicId={clinicId}
        registerPatient={(payload) => createPatient({ data: payload })}
        onRegistered={(patientId) => {
          if (from === "triage") {
            navigate({
              to: "/app/station/triage",
              search: {
                clinicId: clinicId ?? undefined,
                patientId,
              },
            });
            return;
          }
          navigate({ to: `/app/patients/${patientId}` });
        }}
      />
    );
  }

  if (!patientRegistrationForm) {
    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] p-8">
        <div className="text-center space-y-4">
          <h2 className="text-2xl font-semibold text-gray-800">
            {t("patients.registration.unavailableTitle")}
          </h2>
          <p className="text-gray-600">
            {canAdminPatients
              ? t("patients.registration.unavailableBody")
              : t("patients.registration.unavailableProviderBody")}
          </p>
          {canAdminPatients && (
            <Link
              to="/app/patients/customize-registration-form"
              className="mt-4"
            >
              <Button className="primary">
                {t("patients.registration.createForm")}
              </Button>
            </Link>
          )}
        </div>
      </div>
    );
  }

  const handleFieldChange = (field: RegistrationFieldView, value: unknown) => {
    setValue(field.column, value as never, { shouldValidate: true });
  };

  // Computed fields stay in this array so `testIndex` keeps counting them —
  // the e2e fills inputs by positional `register-patient-N`.
  const visibleFields = (patientRegistrationForm?.fields ?? [])
    .filter((field) => field.visible && field.deleted !== true)
    .filter((field) => ruleEvaluation.isVisible(field.id));

  const ecuadorForm = (patientRegistrationForm?.fields ?? []).some(
    (field) => field.column === DOCUMENT_TYPE_COLUMN && !field.deleted,
  );
  const fieldViews: RegistrationFieldView[] = visibleFields.map(
    (field, idx) => {
      const isComputed = hasComputed(ruleEvaluation, field.id);
      const rhfError = formState.errors[field.column]?.message;
      return withEcuadorAdminCopy(
        buildRegistrationFieldView(field, idx, lang, {
          value: watch(field.column),
          required: ruleEvaluation.isRequired(field.id),
          computedDisplay: isComputed
            ? formatComputedValue(getComputed(ruleEvaluation, field.id))
            : null,
          errorMessage: typeof rhfError === "string" ? rhfError : null,
          validatorErrors: Array.from(
            new Set((errorsByFieldId.get(field.id) ?? []).map((e) => e.message)),
          ),
          clinicOptions: clinicsList.map((clinic) => ({
            value: clinic.id,
            label: clinic.name,
          })),
        }),
        t,
        lang,
        ecuadorForm,
      );
    },
  );

  return (
    <div className="pb-4">
      <form onSubmit={handleSubmit(onSubmit)}>
        <div style={{ maxWidth: 500 }} className="space-y-4">
          <div className="space-y-2">
            <Label className="text-muted-foreground">
              {t("common.language.label")}
            </Label>
            <Select value={lang} onValueChange={setLang}>
              <SelectTrigger className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {(["es", "en", "ar"] as const).map((code) => (
                  <SelectItem key={code} value={code}>
                    {formContentLanguageLabel(code, t)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <PatientRegistrationFields
            fields={fieldViews}
            onValueChange={handleFieldChange}
          />

          {/* Hidden RHF-registered inputs hold required-validation and
              submit wiring inside the form, so the renderer above stays
              free of react-hook-form. Computed fields are excluded — they
              are read-only and their values arrive via writeback. */}
          {visibleFields
            .filter((field) => !hasComputed(ruleEvaluation, field.id))
            .map((field) => {
              const required = ruleEvaluation.isRequired(field.id);
              const fieldLabel = Language.getTranslation(field.label, lang);
              return (
                <input
                  key={field.id}
                  type="hidden"
                  {...register(field.column, {
                    required:
                      required &&
                      t("patients.registration.fieldRequired", {
                        label: fieldLabel,
                      }),
                  })}
                />
              );
            })}

          <Button
            type="submit"
            data-testid={"submit-button"}
            className="primary"
          >
            {formState.isSubmitting
              ? t("patients.registration.submitting")
              : t("common.buttons.submit")}
          </Button>
        </div>
      </form>
    </div>
  );
}
