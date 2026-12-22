import { useAppTranslation } from "@/i18n/use-app-translation";

export function SpreadSheetTable() {
  const { t } = useAppTranslation();
  return (
    <div>
      <p>{t("formBuilder.spreadsheet.placeholder")}</p>
    </div>
  );
}
