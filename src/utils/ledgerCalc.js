export function getTodayISO() {
	const now = new Date();
	const offset = now.getTimezoneOffset() * 60000;
	return new Date(now.getTime() - offset).toISOString().slice(0, 10);
}

export function formatSlashDate(isoDate) {
	if (!isoDate) return "";
	const parts = String(isoDate).split("-");
	if (parts.length !== 3) return isoDate;
	const [yyyy, mm, dd] = parts;
	return `${dd}/${mm}/${yyyy}`;
}

export function formatNumber(value) {
	const num = Number(value);
	if (!Number.isFinite(num)) return "0";
	return num.toLocaleString();
}

export function getUSign(num) {
	if (num < 0) return "u+";
	if (num > 0) return "u-";
	return "u";
}

export function formatEditTimestamp(iso) {
	if (!iso) return "";
	const d = new Date(iso);
	if (Number.isNaN(d.getTime())) return iso;
	return d.toLocaleString([], {
		month: "short",
		day: "2-digit",
		hour: "2-digit",
		minute: "2-digit",
	});
}

export const formatEditedStamp = formatEditTimestamp;

export function formatTelegramHandle(handle) {
	const trimmed = String(handle || "").trim();
	if (!trimmed) return "";
	return trimmed.startsWith("@") ? trimmed : `@${trimmed}`;
}

export function roundNearest100(value, advance = 0) {
	const total = (Number(value) || 0) + (Number(advance) || 0);
	return Math.round(total / 100) * 100;
}

// 1. (Morning Win + Evening Win) * gameX
// 2. Morning + Evening - Commission %
// 2 - 1 is results (round nearest 100)
export function calculateEntry(raw = {}) {
	const morning = Number(raw.morning) || 0;
	const evening = Number(raw.evening) || 0;
	const morningWin = Number(raw.morningWin) || 0;
	const eveningWin = Number(raw.eveningWin) || 0;
	const gameX = Number(raw.gameX) || 0;
	const commissionPct = Number(raw.commission) || 0;
	const advance = Number(raw.advance) || 0;

	const step1 = (morningWin + eveningWin) * gameX;
	const gross = morning + evening;
	const commissionValue = gross * (commissionPct / 100);
	const step2 = gross - commissionValue;
	const rawResult = step2 - step1;
	const result = roundNearest100(rawResult);

	return { step1, step2, commissionValue, rawResult, result, advance };
}

export function calcEntryResult(item = {}) {
	const { result, advance } = calculateEntry(item);
	return advance !== 0 ? roundNearest100(result, advance) : result;
}

export function buildCopyText(item, calc) {
	const dateStr = formatSlashDate(item.originalDate);
	const customer = item.customerName || "Customer";
	const morning = Number(item.morning) || 0;
	const evening = Number(item.evening) || 0;
	const morningWin = Number(item.morningWin) || 0;
	const eveningWin = Number(item.eveningWin) || 0;
	const advance = Number(item.advance) || 0;

	const baseResult = Number(calc?.result) || 0;
	const lines = [
		`${dateStr} - ${customer}`,
		`${morning.toLocaleString()} ( ${morningWin.toLocaleString()} )`,
		`${evening.toLocaleString()} ( ${eveningWin.toLocaleString()} )`,
	];

	if (advance !== 0) {
		const afterAdvance = roundNearest100(baseResult, advance);
		const afterSign = getUSign(afterAdvance);
		const beforeSign = getUSign(roundNearest100(baseResult));
		lines.push(`${beforeSign} ${Math.abs(baseResult).toLocaleString()}`);
		lines.push(
			`Total ${afterSign} ${Math.abs(afterAdvance).toLocaleString()}`,
		);
	} else {
		const sign = getUSign(baseResult);
		lines.push(`Total ${sign} ${Math.abs(baseResult).toLocaleString()}`);
	}

	return lines.join("\n");
}

export function buildEntryCopyText(item = {}) {
	const calc = calculateEntry(item);
	return buildCopyText(item, calc);
}

export async function copyPlainText(text) {
	const str = String(text ?? "");
	if (!str) return;

	if (
		typeof navigator !== "undefined" &&
		navigator.clipboard &&
		typeof navigator.clipboard.writeText === "function"
	) {
		await navigator.clipboard.writeText(str);
		return;
	}

	if (typeof document !== "undefined") {
		const textarea = document.createElement("textarea");
		textarea.value = str;
		textarea.setAttribute("readonly", "");
		textarea.style.position = "fixed";
		textarea.style.opacity = "0";
		document.body.appendChild(textarea);
		textarea.select();
		try {
			const ok = document.execCommand("copy");
			if (!ok) throw new Error("execCommand copy failed");
		} finally {
			document.body.removeChild(textarea);
		}
	}
}
