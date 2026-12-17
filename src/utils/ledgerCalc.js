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

export function get3dSign(num) {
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
	const result = roundNearest100(step2 - step1);

	return { step1, step2, commissionValue, result, advance };
}

export function has3dEntry(raw = {}) {
	const sale3d = Number(raw.sale3d ?? raw.sailing3d) || 0;
	const directWin3d = Number(raw.directWin3d ?? raw.direct3d) || 0;
	const roundWin3d = Number(raw.roundWin3d ?? raw.round3d) || 0;
	return Boolean(raw.has3d) || sale3d > 0 || directWin3d > 0 || roundWin3d > 0;
}

// 3D Net = (Sale - 3D Commission %) - ((Direct Win * DirectX) + (Round Win * RoundX))
export function calculate3dEntry(raw = {}) {
	const sale3d = Number(raw.sale3d ?? raw.sailing3d) || 0;
	const commission3dPct = Number(raw.commission3d) || 0;
	const directWin3d = Number(raw.directWin3d ?? raw.direct3d) || 0;
	const roundWin3d = Number(raw.roundWin3d ?? raw.round3d) || 0;
	const gameX3d = Number(raw.gameX3d ?? raw.directX3d) || 0;
	const roundX3d = Number(raw.roundX3d) || 0;

	const commissionValue3d = sale3d * (commission3dPct / 100);
	const afterCommission3d = sale3d - commissionValue3d;
	const winTotal3d = directWin3d * gameX3d + roundWin3d * roundX3d;
	const result3d = roundNearest100(afterCommission3d - winTotal3d);
	const active3d = has3dEntry(raw);

	return {
		active3d,
		sale3d,
		commission3dPct,
		commissionValue3d,
		afterCommission3d,
		directWin3d,
		roundWin3d,
		gameX3d,
		roundX3d,
		winTotal3d,
		result3d,
	};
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

	const calc3d = calculate3dEntry(item);
	if (calc3d.active3d) {
		const sign3d = get3dSign(calc3d.result3d);
		const saleFormatted = calc3d.sale3d.toLocaleString();
		const directFormatted = calc3d.directWin3d.toLocaleString();
		const roundFormatted = calc3d.roundWin3d.toLocaleString();
		const net3dFormatted = Math.abs(calc3d.result3d).toLocaleString();

		return [
			"2D",
			...lines,
			"",
			"3D",
			`${saleFormatted} ( ${directFormatted} / ${roundFormatted} )`,
			`${sign3d}${net3dFormatted}`,
		].join("\n");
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
