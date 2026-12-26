/**
 * Who may edit a saved consultation Event Form.
 *
 * The author is `events.recorded_by_user_id`. Legacy or mobile-synced rows
 * with no author stay editable only by admin / super_admin.
 */
export function canEditConsultationEvent(input: {
	role: string | null | undefined;
	userId: string | null | undefined;
	recordedByUserId: string | null | undefined;
}): boolean {
	if (!input.userId) return false;
	if (input.role === "admin" || input.role === "super_admin") return true;
	if (input.role !== "provider") return false;
	return (
		Boolean(input.recordedByUserId) && input.recordedByUserId === input.userId
	);
}
