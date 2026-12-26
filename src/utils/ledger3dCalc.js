import { formatNumber, formatSlashDate, roundNearest100 } from "./ledgerCalc";

// 3D net result အတွက် + / - sign သီးသန့် (Card / ဒိုင် အမြင်)
export function get3dSign(num) {
	const value = Number(num) || 0;
	if (value > 0) return "+";
	if (value < 0) return "-";
	return "";
}

// 3D figure တစ်ခုခု ထည့်ထားလား စစ်တဲ့ helper
export function has3dFigure(raw = {}) {
	const sale3d = Number(raw.sale3d ?? raw.sailing3d) || 0;
	const directWin3d = Number(raw.directWin3d ?? raw.direct3d) || 0;
	const roundWin3d = Number(raw.roundWin3d ?? raw.round3d) || 0;
	return sale3d !== 0 || directWin3d !== 0 || roundWin3d !== 0;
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
	const rawResult3d = afterCommission3d - winTotal3d;
	const result3d = roundNearest100(rawResult3d);

	return {
		sale3d,
		commission3dPct,
		commissionValue3d,
		afterCommission3d,
		rawResult3d,
		directWin3d,
		roundWin3d,
		gameX3d,
		roundX3d,
		winTotal3d,
		result3d,
	};
}

export function calc3dEntryResult(item = {}) {
	return calculate3dEntry(item).result3d;
}

export function build3dCopyText(entry = {}) {
	const calc3d = calculate3dEntry(entry);
	const dateStr = formatSlashDate(entry.originalDate);
	const customer = entry.customerName || "Customer";
	const sign3d = get3dSign(calc3d.result3d);

	// Copy မှာ ထိုးသားအမြင်ဖြစ်လို့ sign ပြောင်းပြန်လှန်ပြီး u- / u+ ထုတ်ပေးမယ်
	const customerSignText = sign3d
		? `u${sign3d === "+" ? "- " : "+ "}${formatNumber(
				Math.abs(calc3d.result3d),
		  )}`
		: formatNumber(0);

	const lines = ["3D"];
	if (dateStr || customer) {
		lines.push(`${dateStr} - ${customer}`.trim());
	}
	lines.push(
		`${formatNumber(calc3d.sale3d)} ( ${formatNumber(
			calc3d.directWin3d,
		)} / ${formatNumber(calc3d.roundWin3d)} )`,
	);
	lines.push(customerSignText);

	return lines.join("\n");
}
