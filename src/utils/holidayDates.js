export const HOLIDAY_DATES_STORAGE_KEY = "ledger_holiday_dates";

const ISO_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const SLASH_DMY_RE = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/;

function pad2(n) {
	return String(n).padStart(2, "0");
}

function buildValidIso(year, month, day) {
	const y = Number(year);
	const m = Number(month);
	const d = Number(day);
	if (!Number.isInteger(y) || !Number.isInteger(m) || !Number.isInteger(d)) {
		return "";
	}
	if (y < 1900 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) {
		return "";
	}
	const dt = new Date(Date.UTC(y, m - 1, d));
	if (
		dt.getUTCFullYear() !== y ||
		dt.getUTCMonth() !== m - 1 ||
		dt.getUTCDate() !== d
	) {
		return "";
	}
	return `${y}-${pad2(m)}-${pad2(d)}`;
}

// Supports both "1/1/2026" / "31/01/2026" (DD/MM/YYYY) and "2026-01-01" (YYYY-MM-DD)
export function parseHolidayDateToIso(rawInput) {
	if (typeof rawInput !== "string") return "";
	const trimmed = rawInput.trim();
	if (!trimmed) return "";

	const slashMatch = SLASH_DMY_RE.exec(trimmed);
	if (slashMatch) {
		const [, dayStr, monthStr, yearStr] = slashMatch;
		return buildValidIso(yearStr, monthStr, dayStr);
	}

	const isoMatch = ISO_RE.exec(trimmed);
	if (isoMatch) {
		const [, yearStr, monthStr, dayStr] = isoMatch;
		return buildValidIso(yearStr, monthStr, dayStr);
	}

	return "";
}

// Formats "2026-01-01" -> "1/1/2026" (D/M/YYYY matching user's example)
export function formatHolidayDisplayDate(isoDate) {
	const iso = parseHolidayDateToIso(isoDate);
	if (!iso) return String(isoDate || "");
	const [y, m, d] = iso.split("-");
	return `${Number(d)}/${Number(m)}/${y}`;
}

export function sortIsoDatesAsc(list = []) {
	return [...list].sort((a, b) => String(a).localeCompare(String(b)));
}

export function getHolidayDates() {
	try {
		const raw = localStorage.getItem(HOLIDAY_DATES_STORAGE_KEY);
		if (!raw) return [];
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return [];

		const unique = new Set();
		for (const item of parsed) {
			const iso = parseHolidayDateToIso(String(item || ""));
			if (iso) unique.add(iso);
		}
		return sortIsoDatesAsc(Array.from(unique));
	} catch (error) {
		console.error("Failed to read holiday dates:", error);
		return [];
	}
}

export function saveHolidayDates(dates = []) {
	try {
		const unique = new Set();
		for (const item of Array.isArray(dates) ? dates : []) {
			const iso = parseHolidayDateToIso(String(item || ""));
			if (iso) unique.add(iso);
		}
		const sorted = sortIsoDatesAsc(Array.from(unique));
		localStorage.setItem(HOLIDAY_DATES_STORAGE_KEY, JSON.stringify(sorted));
		return sorted;
	} catch (error) {
		console.error("Failed to save holiday dates:", error);
		throw error;
	}
}

export function addHolidayDatesBulk(existingDates = [], rawText = "") {
	const tokens = String(rawText || "")
		.split(/[\n,;]+/)
		.map((s) => s.trim())
		.filter(Boolean);

	const added = [];
	const invalid = [];

	for (const token of tokens) {
		const iso = parseHolidayDateToIso(token);
		if (iso) {
			added.push(iso);
		} else {
			invalid.push(token);
		}
	}

	const nextList = saveHolidayDates([...existingDates, ...added]);
	return {
		holidays: nextList,
		addedCount: added.length,
		invalid,
	};
}

export function removeHolidayDate(existingDates = [], targetIso) {
	const normalized = parseHolidayDateToIso(targetIso);
	const filtered = (Array.isArray(existingDates) ? existingDates : []).filter(
		(d) => parseHolidayDateToIso(d) !== normalized,
	);
	return saveHolidayDates(filtered);
}
