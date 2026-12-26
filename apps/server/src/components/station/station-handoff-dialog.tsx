import { Button } from "@/components/ui/button";
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/components/ui/dialog";
import { useAppTranslation } from "@/i18n/use-app-translation";
import type { RemainingVisitArea } from "@/lib/station-flow";

type Props = {
	areas: RemainingVisitArea[] | null;
	onConfirm: () => void;
};

export function remainingAreaLabels(
	areas: RemainingVisitArea[],
	pharmacyLabel: string,
): string[] {
	return areas
		.map((area) => (area.kind === "pharmacy" ? pharmacyLabel : area.name))
		.filter((label) => label.trim().length > 0);
}

export function StationHandoffDialog({ areas, onConfirm }: Props) {
	const { t } = useAppTranslation();
	const labels = remainingAreaLabels(areas ?? [], t("station.pharmacy.title"));
	const open = labels.length > 0;

	return (
		<Dialog
			open={open}
			onOpenChange={(next) => {
				if (!next) onConfirm();
			}}
		>
			<DialogContent showCloseButton={false}>
				<DialogHeader>
					<DialogTitle>{t("station.handoff.title")}</DialogTitle>
					<DialogDescription>
						{t("station.handoff.message", { areas: labels.join(", ") })}
					</DialogDescription>
				</DialogHeader>
				<DialogFooter>
					<Button type="button" onClick={onConfirm}>
						{t("station.handoff.gotIt")}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	);
}
