export const START_WEEK_MARKER_STORAGE_KEY = "ledger_start_week_marker";

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidIsoDate(value) {
	if (typeof value !== "string" || !ISO_DATE_RE.test(value.trim())) {
		return false;
	}
	const [year, month, day] = value.trim().split("-").map(Number);
	const dt = new Date(Date.UTC(year, month - 1, day));
	return (
		dt.getUTCFullYear() === year &&
		dt.getUTCMonth() === month - 1 &&
		dt.getUTCDate() === day
	);
}

export function getStartWeekMarker() {
	try {
		const raw = localStorage.getItem(START_WEEK_MARKER_STORAGE_KEY);
		if (!raw) return "";
		const trimmed = String(raw).trim();
		return isValidIsoDate(trimmed) ? trimmed : "";
	} catch (error) {
		console.error("Failed to read start week marker:", error);
		return "";
	}
}

export function saveStartWeekMarker(dateStr) {
	try {
		const trimmed = String(dateStr || "").trim();
		if (!trimmed) {
			localStorage.removeItem(START_WEEK_MARKER_STORAGE_KEY);
			return "";
		}
		if (!isValidIsoDate(trimmed)) {
			throw new Error("Invalid start week marker date");
		}
		localStorage.setItem(START_WEEK_MARKER_STORAGE_KEY, trimmed);
		return trimmed;
	} catch (error) {
		console.error("Failed to save start week marker:", error);
		throw error;
	}
}

export function clearStartWeekMarker() {
	try {
		localStorage.removeItem(START_WEEK_MARKER_STORAGE_KEY);
	} catch (error) {
		console.error("Failed to clear start week marker:", error);
	}
}

export function getFallbackWeekStartDate(daysBack = 6) {
	const now = new Date();
	const start = new Date(now);
	start.setDate(now.getDate() - daysBack);

	const year = start.getFullYear();
	const month = String(start.getMonth() + 1).padStart(2, "0");
	const day = String(start.getDate()).padStart(2, "0");
	return `${year}-${month}-${day}`;
}

export function resolveDefaultCompoundStartDate(markerDate, fallbackStartDate) {
	if (isValidIsoDate(markerDate)) {
		return markerDate.trim();
	}
	return fallbackStartDate || getFallbackWeekStartDate(6);
}
