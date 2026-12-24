import { Capacitor } from "@capacitor/core";
import { loadPrefs } from "../db/ledgerDb";
import { normalizePrinterSettings } from "./printerSettings";
import { sendPrinterBytes } from "./nativeThermalPrinter";

function escapeHtml(value) {
	return String(value ?? "").replace(/[&<>"']/g, (character) => {
		const entities = {
			"&": "&amp;",
			"<": "&lt;",
			">": "&gt;",
			'"': "&quot;",
			"'": "&#39;",
		};
		return entities[character];
	});
}

export function createThermalReceiptHtml({
	title,
	customer,
	date,
	rows,
	totalLabel,
	totalValue,
}) {
	const rowMarkup = rows
		.map(
			([label, value]) =>
				`<div class="row"><span>${escapeHtml(label)}</span><span class="value">${escapeHtml(value)}</span></div>`,
		)
		.join("");

	return `<!doctype html>
<html lang="my">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
	@page { size: 80mm auto; margin: 4mm; }
	* { box-sizing: border-box; }
	html, body { margin: 0; padding: 0; }
	body {
		width: 72mm;
		color: #111;
		font-family: "Noto Sans Myanmar", "Pyidaungsu", "Myanmar Text", sans-serif;
		font-size: 11pt;
		line-height: 1.5;
		-webkit-print-color-adjust: exact;
		print-color-adjust: exact;
	}
	.receipt { width: 100%; }
	header { text-align: center; padding-bottom: 3mm; }
	h1 { margin: 0; font-size: 13pt; font-weight: 700; }
	.customer { margin-top: 2mm; overflow-wrap: anywhere; }
	.date { margin-top: 1mm; font-size: 9pt; }
	.divider { border-top: 1px dashed #111; margin: 3mm 0; }
	.row { display: flex; justify-content: space-between; gap: 3mm; margin: 1mm 0; }
	.row > span:first-child { min-width: 0; overflow-wrap: anywhere; }
	.value { flex: 0 0 auto; max-width: 55%; text-align: right; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
	.total { margin-top: 2mm; font-size: 12pt; font-weight: 700; }
	@media screen {
		body { margin: 8mm auto; padding: 4mm; box-shadow: 0 1mm 5mm #999; }
	}
	@media print {
		body { width: 72mm; }
	}
</style>
</head>
<body>
	<main class="receipt">
		<header>
			<h1>${escapeHtml(title)}</h1>
			<div class="customer">${escapeHtml(customer)}</div>
			<div class="date">${escapeHtml(date)}</div>
		</header>
		<div class="divider"></div>
		${rowMarkup}
		<div class="divider"></div>
		<div class="row total"><span>${escapeHtml(totalLabel)}</span><span class="value">${escapeHtml(totalValue)}</span></div>
		<div class="divider"></div>
	</main>
</body>
</html>`;
}

function formatEscPosReceipt(receipt) {
	const lines = [];
	const center = [0x1b, 0x61, 0x01];
	const left = [0x1b, 0x61, 0x00];
	const boldOn = [0x1b, 0x45, 0x01];
	const boldOff = [0x1b, 0x45, 0x00];
	const init = [0x1b, 0x40];
	const divider = "-".repeat(42);
	const rowText = (label, value) => {
		const safeLabel = String(label ?? "").slice(0, 29);
		const safeValue = String(value ?? "").slice(0, 13);
		return `${safeLabel.padEnd(30)}${safeValue.padStart(12)}`;
	};
	const encoder = new TextEncoder();
	const appendText = (text) => Array.from(encoder.encode(text));

	lines.push(...init, ...center, ...boldOn);
	lines.push(...appendText(`${receipt.title || "LEDGER RECEIPT"}\n`));
	lines.push(...boldOff, ...appendText(`${receipt.customer || ""}\n`));
	if (receipt.date) lines.push(...appendText(`${receipt.date}\n`));
	lines.push(...left, ...appendText(`${divider}\n`));
	for (const [label, value] of receipt.rows || []) {
		lines.push(...appendText(`${rowText(label, value)}\n`));
	}
	lines.push(...appendText(`${divider}\n`), ...boldOn);
	lines.push(
		...appendText(
			`${rowText(receipt.totalLabel || "Total", receipt.totalValue)}\n`,
		),
	);
	lines.push(...boldOff, ...appendText(`${divider}\n\n\n`));
	lines.push(0x1d, 0x56, 0x00);
	return new Uint8Array(lines);
}

export async function printThermalReceipt(receipt) {
	const settings = normalizePrinterSettings(loadPrefs());
	if (!settings.thermalPrinterEnabled) {
		throw new Error("Enable receipt printing in Printer Settings first");
	}
	if (Capacitor.isNativePlatform()) {
		await sendPrinterBytes(formatEscPosReceipt(receipt));
		return;
	}

	const printWindow = window.open("", "_blank");
	if (!printWindow) {
		throw new Error("Allow pop-ups to open the thermal receipt for printing");
	}

	printWindow.opener = null;
	printWindow.document.open();
	printWindow.document.write(createThermalReceiptHtml(receipt));
	printWindow.document.close();
	window.setTimeout(() => {
		if (!printWindow.closed) {
			printWindow.focus();
			printWindow.print();
		}
	}, 250);
}
