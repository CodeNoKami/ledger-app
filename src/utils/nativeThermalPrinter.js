import { Capacitor, registerPlugin } from "@capacitor/core";

const NativeThermalPrinter = registerPlugin("ThermalPrinter");

function getAndroidPrinterPlugin(transport = "bluetooth or USB") {
	if (!Capacitor.isNativePlatform()) {
		throw new Error(`${transport} printer transport requires the Ledger Android app`);
	}
	if (Capacitor.getPlatform() !== "android") {
		throw new Error(`${transport} printer transport is available on Android`);
	}
	return NativeThermalPrinter;
}

export function isAndroidPrinterAvailable() {
	return (
		Capacitor.isNativePlatform() && Capacitor.getPlatform() === "android"
	);
}

export async function getPrinterStatus() {
	return getAndroidPrinterPlugin().getStatus();
}

export async function listBluetoothPrinters() {
	return getAndroidPrinterPlugin().listBluetoothDevices();
}

export async function listUsbPrinters() {
	return getAndroidPrinterPlugin().listUsbDevices();
}

export async function connectBluetoothPrinter(device) {
	const address =
		typeof device?.address === "string" ? device.address.trim() : "";
	if (!address) {
		throw new Error("Select a paired Bluetooth printer with a valid address.");
	}
	return getAndroidPrinterPlugin().connectBluetooth({
		address,
		name: typeof device?.name === "string" ? device.name.trim() : "",
	});
}

export async function connectUsbPrinter(device) {
	const vendorId = Number(device?.vendorId);
	const productId = Number(device?.productId);
	if (
		!Number.isInteger(vendorId) ||
		vendorId < 0 ||
		vendorId > 0xffff ||
		!Number.isInteger(productId) ||
		productId < 0 ||
		productId > 0xffff
	) {
		throw new Error("Select a USB printer with valid vendor and product IDs.");
	}
	return getAndroidPrinterPlugin().connectUsb({
		vendorId,
		productId,
		name: typeof device?.name === "string" ? device.name.trim() : "",
	});
}

export async function connectLanPrinter(host, port) {
	return getAndroidPrinterPlugin("LAN").connectLan({ host, port });
}

export async function disconnectPrinter() {
	return getAndroidPrinterPlugin().disconnect();
}

function toBase64(bytes) {
	let binary = "";
	const chunkSize = 0x8000;
	for (let offset = 0; offset < bytes.length; offset += chunkSize) {
		const chunk = bytes.subarray(offset, offset + chunkSize);
		binary += String.fromCharCode(...chunk);
	}
	return globalThis.btoa(binary);
}

export async function sendPrinterBytes(bytes) {
	let payload;
	try {
		if (ArrayBuffer.isView(bytes)) {
			payload = new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength);
		} else {
			payload = new Uint8Array(bytes);
		}
	} catch {
		throw new Error("Printer data must be a byte array or ArrayBuffer.");
	}
	if (payload.length === 0) {
		throw new Error("Cannot send an empty receipt to the printer.");
	}
	return getAndroidPrinterPlugin().send({
		data: toBase64(payload),
	});
}
