import { Button } from "@/components/ui/button";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { useTranslation } from "react-i18next";
import type { Pagination } from "@/lib/server-functions/builders";
import { i18n } from "@/i18n/instance";

type Props = {
  pagination: Pagination;
  onPageChange: (offset: number) => void;
  loading?: boolean;
};

type Translate = (
  key: string,
  options?: Record<string, unknown>,
) => string;

const defaultTranslate: Translate = (key, options) => i18n.t(key, options);

/** Simple prev/next pagination bar with page info. */
export function PaginationControls({ pagination, onPageChange, loading }: Props) {
  const { t } = useTranslation();
  const translate: Translate = (key, options) => t(key, options);
  const { offset, limit, total, hasMore } = pagination;
  const currentPage = Math.floor(offset / limit) + 1;
  const totalPages = total > 0 ? Math.ceil(total / limit) : 1;
  const hasPrev = offset > 0;

  return (
    <div className="flex items-center justify-between pt-4">
      <span className="text-sm text-muted-foreground">
        {displayRange(offset, limit, total, translate)}
      </span>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={!hasPrev || loading}
          onClick={() => onPageChange(Math.max(0, offset - limit))}
        >
          <ChevronLeft className="h-4 w-4" />
          {t("common.pagination.prev")}
        </Button>
        <span className="text-sm text-muted-foreground">
          {t("common.pagination.page", {
            current: currentPage,
            total: totalPages,
          })}
        </span>
        <Button
          variant="outline"
          size="sm"
          disabled={!hasMore || loading}
          onClick={() => onPageChange(offset + limit)}
        >
          {t("common.pagination.next")}
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}

/** Derive page number (1-indexed) from offset + limit. */
export const pageFromOffset = (offset: number, limit: number): number =>
  Math.floor(Math.max(0, offset) / Math.max(1, limit)) + 1;

/** Derive total page count from total items + limit. */
export const totalPages = (total: number, limit: number): number =>
  total > 0 ? Math.ceil(total / Math.max(1, limit)) : 1;

/** Derive the display range string, e.g. "1–10 of 42". */
export const displayRange = (
  offset: number,
  limit: number,
  total: number,
  translate: Translate = defaultTranslate,
): string => {
  if (total <= 0) return translate("common.pagination.noResults");
  const start = offset + 1;
  const end = Math.min(offset + limit, total);
  return translate("common.pagination.range", { start, end, total });
};
