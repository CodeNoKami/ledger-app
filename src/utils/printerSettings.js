export const DEFAULT_PRINTER_SETTINGS = {
	thermalPrinterEnabled: false,
	printerTransport: "bluetooth",
	bluetoothDeviceAddress: "",
	bluetoothDeviceName: "",
	usbVendorId: null,
	usbProductId: null,
	usbDeviceName: "",
	lanHost: "",
	lanPort: 9100,
	paperSize: "80mm",
	printFooterNote: "",
};

export const PRINTER_SETTING_KEYS = Object.keys(DEFAULT_PRINTER_SETTINGS);

function normalizeDeviceId(value) {
	const id = Number(value);
	return Number.isInteger(id) && id >= 0 && id <= 0xffff ? id : null;
}

function normalizePort(value) {
	const port = Number(value);
	return Number.isInteger(port) && port > 0 && port <= 65535
		? port
		: DEFAULT_PRINTER_SETTINGS.lanPort;
}

function normalizeText(value) {
	return typeof value === "string" ? value.trim() : "";
}

function normalizePaperSize(value) {
	return value === "58mm" || value === "80mm"
		? value
		: DEFAULT_PRINTER_SETTINGS.paperSize;
}

export function normalizePrinterSettings(value = {}) {
	const settings =
		value && typeof value === "object" && !Array.isArray(value) ? value : {};
	const allowedTransports = new Set(["bluetooth", "usb", "lan"]);

	return {
		thermalPrinterEnabled: settings.thermalPrinterEnabled === true,
		printerTransport: allowedTransports.has(settings.printerTransport)
			? settings.printerTransport
			: DEFAULT_PRINTER_SETTINGS.printerTransport,
		bluetoothDeviceAddress: normalizeText(settings.bluetoothDeviceAddress),
		bluetoothDeviceName: normalizeText(settings.bluetoothDeviceName),
		usbVendorId: normalizeDeviceId(settings.usbVendorId),
		usbProductId: normalizeDeviceId(settings.usbProductId),
		usbDeviceName: normalizeText(settings.usbDeviceName),
		lanHost: normalizeText(settings.lanHost),
		lanPort: normalizePort(settings.lanPort),
		paperSize: normalizePaperSize(settings.paperSize),
		printFooterNote: normalizeText(settings.printFooterNote),
	};
}
