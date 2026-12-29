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

function getPaperConfig(paperSize) {
  return paperSize === "58mm"
    ? { widthMm: 58, marginMm: 3, contentWidthMm: 52, columns: 32 }
    : { widthMm: 80, marginMm: 4, contentWidthMm: 72, columns: 42 };
}

export function createThermalReceiptHtml({
  title,
  customer,
  date,
  rows,
  totalLabel,
  totalValue,
  paperSize,
  footerNote,
} = {}) {
  const paper = getPaperConfig(paperSize);
  const rowMarkup = (Array.isArray(rows) ? rows : [])
    .map((row) => {
      const [label, value] = Array.isArray(row) ? row : [];
      return `<div class="row"><span>${escapeHtml(label)}</span><span class="value">${escapeHtml(value)}</span></div>`;
    })
    .join("");
  const footerMarkup = String(footerNote || "").trim()
    ? `<div class="divider"></div><div class="footer-note"><strong>Note:</strong> ${escapeHtml(footerNote)}</div>`
    : "";

  return `<!doctype html>
<html lang="my">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escapeHtml(title)}</title>
<style>
	@page { size: ${paper.widthMm}mm auto; margin: ${paper.marginMm}mm; }
	* { box-sizing: border-box; }
	html, body { margin: 0; padding: 0; }
	body {
		width: ${paper.contentWidthMm}mm;
		max-width: calc(100% - 2mm);
		color: #111;
		font-family: "Noto Sans Myanmar", "Pyidaungsu", "Myanmar Text", sans-serif;
		font-size: 11pt;
		line-height: 1.5;
		-webkit-print-color-adjust: exact;
		print-color-adjust: exact;
	}
	.receipt { width: 100%; }
	header { min-width: 0; text-align: center; padding-bottom: 3mm; }
	h1 { margin: 0; font-size: 13pt; font-weight: 700; overflow-wrap: anywhere; word-break: break-word; }
	.customer, .footer-note { min-width: 0; overflow-wrap: anywhere; word-break: break-word; }
	.customer { margin-top: 2mm; }
	.date { margin-top: 1mm; font-size: 9pt; }
	.divider { border-top: 2px dashed #111; margin: 3mm 0; }
	.row { display: flex; min-width: 0; justify-content: space-between; gap: 2mm; margin: 1mm 0; }
	.row > span:first-child { flex: 1 1 58%; min-width: 0; max-width: 58%; overflow-wrap: anywhere; word-break: break-word; }
	.value { flex: 0 1 42%; min-width: 0; max-width: 42%; text-align: right; overflow-wrap: anywhere; word-break: break-word; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-variant-numeric: tabular-nums; }
	.total { margin-top: 2mm; font-size: 12pt; font-weight: 700; }
	@media screen {
		body { margin: 8px auto; max-width: calc(100% - 8mm); padding: 4mm; box-shadow: 0 1mm 5mm #999; }
	}
	@media print {
		body { width: ${paper.contentWidthMm}mm; max-width: none; padding: 0; }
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
		${footerMarkup}
		<div class="divider"></div>
	</main>
</body>
</html>`;
}

function wrapEscPosText(value, maxColumns) {
  const text = String(value ?? "")
    .trim()
    .replace(/\s+/g, " ");
  if (!text) return [""];

  const lines = [];
  let line = "";
  for (const word of text.split(" ")) {
    let remaining = Array.from(word);
    while (remaining.length > maxColumns) {
      if (line) {
        lines.push(line);
        line = "";
      }
      lines.push(remaining.slice(0, maxColumns).join(""));
      remaining = remaining.slice(maxColumns);
    }

    const chunk = remaining.join("");
    if (!chunk) continue;
    if (!line) {
      line = chunk;
    } else if (line.length + 1 + chunk.length <= maxColumns) {
      line += ` ${chunk}`;
    } else {
      lines.push(line);
      line = chunk;
    }
  }
  if (line) lines.push(line);
  return lines;
}

function formatEscPosReceipt(receipt) {
  const lines = [];
  const paper = getPaperConfig(receipt.paperSize);
  const center = [0x1b, 0x61, 0x01];
  const left = [0x1b, 0x61, 0x00];
  const boldOn = [0x1b, 0x45, 0x01];
  const boldOff = [0x1b, 0x45, 0x00];
  const init = [0x1b, 0x40];
  const divider = "-".repeat(paper.columns);
  const rowText = (label, value) => {
    const valueWidth = Math.max(8, Math.floor(paper.columns * 0.34));
    const labelWidth = paper.columns - valueWidth - 1;
    const labelLines = wrapEscPosText(label, labelWidth);
    const valueLines = wrapEscPosText(value, valueWidth);
    const lineCount = Math.max(labelLines.length, valueLines.length);
    return Array.from({ length: lineCount }, (_, index) => {
      const safeLabel = labelLines[index] || "";
      const safeValue = valueLines[index] || "";
      return `${safeLabel.padEnd(labelWidth)} ${safeValue.padStart(valueWidth)}`;
    });
  };
  const encoder = new TextEncoder();
  const appendText = (text) => Array.from(encoder.encode(text));
  const appendWrapped = (text, width) => {
    lines.push(...appendText(`${wrapEscPosText(text, width).join("\n")}\n`));
  };

  lines.push(...init, ...center, ...boldOn);
  appendWrapped(receipt.title || "LEDGER RECEIPT", paper.columns);
  lines.push(...boldOff);
  if (receipt.customer) appendWrapped(receipt.customer, paper.columns);
  if (receipt.date) appendWrapped(receipt.date, paper.columns);
  lines.push(...left, ...appendText(`${divider}\n`));
  for (const row of Array.isArray(receipt.rows) ? receipt.rows : []) {
    const [label, value] = Array.isArray(row) ? row : [];
    lines.push(...appendText(`${rowText(label, value).join("\n")}\n`));
  }
  lines.push(...appendText(`${divider}\n`), ...boldOn);
  lines.push(
    ...appendText(
      `${rowText(receipt.totalLabel || "Total", receipt.totalValue).join("\n")}\n`,
    ),
  );
  lines.push(...boldOff);
  if (String(receipt.footerNote || "").trim()) {
    lines.push(...appendText(`${divider}\n`));
    appendWrapped(`Note: ${receipt.footerNote}`, paper.columns);
  }
  lines.push(...appendText(`${divider}\n\n\n`));
  lines.push(0x1d, 0x56, 0x00);
  return new Uint8Array(lines);
}

export async function printThermalReceipt(receipt) {
  const settings = normalizePrinterSettings(loadPrefs());
  if (!settings.thermalPrinterEnabled) {
    throw new Error("Enable receipt printing in Printer Settings first");
  }
  const printReceipt = {
    ...receipt,
    paperSize:
      receipt?.paperSize === "58mm" || receipt?.paperSize === "80mm"
        ? receipt.paperSize
        : settings.paperSize,
    footerNote:
      typeof receipt?.footerNote === "string"
        ? receipt.footerNote
        : settings.printFooterNote,
  };
  if (Capacitor.isNativePlatform()) {
    await sendPrinterBytes(formatEscPosReceipt(printReceipt));
    return;
  }

  const printWindow = window.open("", "_blank");
  if (!printWindow) {
    throw new Error("Allow pop-ups to open the thermal receipt for printing");
  }

  printWindow.opener = null;
  printWindow.document.open();
  printWindow.document.write(createThermalReceiptHtml(printReceipt));
  printWindow.document.close();
  window.setTimeout(() => {
    if (!printWindow.closed) {
      printWindow.focus();
      printWindow.print();
    }
  }, 250);
}
