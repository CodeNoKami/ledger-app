export const ENTRY_EDIT_LOCK_DURATIONS = ["never", "7d", "10d", "15d", "30d"];
export const DEFAULT_ENTRY_EDIT_LOCK_DURATION = "10d";

const DURATION_MS = {
	"7d": 7 * 24 * 60 * 60 * 1000,
	"10d": 10 * 24 * 60 * 60 * 1000,
	"15d": 15 * 24 * 60 * 60 * 1000,
	"30d": 30 * 24 * 60 * 60 * 1000,
};

export function normalizeEntryEditLockDuration(value) {
	return ENTRY_EDIT_LOCK_DURATIONS.includes(value)
		? value
		: DEFAULT_ENTRY_EDIT_LOCK_DURATION;
}

function parseCreatedAt(value) {
	if (typeof value === "number") {
		return Number.isFinite(value) ? value : NaN;
	}
	if (typeof value !== "string" || !value.trim()) return NaN;

	const timestamp = value.trim();
	const sqliteTimestamp =
		/^(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2}:\d{2}(?:\.\d+)?)$/.exec(timestamp);
	const parsed = Date.parse(
		sqliteTimestamp
			? `${sqliteTimestamp[1]}T${sqliteTimestamp[2]}Z`
			: timestamp,
	);
	return Number.isFinite(parsed) ? parsed : NaN;
}

export function getEntryEditLockStatus(
	entry,
	duration = DEFAULT_ENTRY_EDIT_LOCK_DURATION,
	now = Date.now(),
) {
	const selectedDuration = normalizeEntryEditLockDuration(duration);
	if (selectedDuration === "never") {
		return { locked: false, remainingMs: 0 };
	}

	const createdAt = entry?.created_at ?? entry?.createdAt;
	const createdAtMs = parseCreatedAt(createdAt);
	if (!Number.isFinite(createdAtMs) || !Number.isFinite(now)) {
		return { locked: false, remainingMs: 0 };
	}

	const remainingMs = DURATION_MS[selectedDuration] - (now - createdAtMs);
	return {
		locked: remainingMs > 0,
		remainingMs: Math.max(0, remainingMs),
	};
}

export function isEntryEditLocked(entry, duration, now) {
	return getEntryEditLockStatus(entry, duration, now).locked;
}

export function formatEntryEditLockStatus(remainingMs) {
	const days = Math.ceil(remainingMs / (24 * 60 * 60 * 1000));
	return `Edit locked · ${days} ${days === 1 ? "day" : "days"} remaining`;
}
