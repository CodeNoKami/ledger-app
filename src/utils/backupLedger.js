import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";

export const BACKUP_SCHEMA_VERSION = 1;

function normalizeCustomer(c = {}, idx = 0) {
	const telegram = String(c.telegram ?? c.handle ?? "").trim();
	const phoneNo = String(c.phoneNo ?? c.phone ?? "").trim();

	return {
		id: String(c.id || `cust-${Date.now()}-${idx}`),
		name: String(c.name || "").trim(),
		gameX: Number(c.gameX) || 0,
		commission: Number(c.commission) || 0,
		telegram,
		phoneNo,
	};
}

function normalizeEntry(e = {}, idx = 0) {
	const telegram = String(
		e.telegram ?? e.customerHandle ?? e.handle ?? "",
	).trim();
	const phoneNo = String(e.phoneNo ?? e.customerPhone ?? e.phone ?? "").trim();

	return {
		id: String(e.id || `entry-${Date.now()}-${idx}`),
		customerId: e.customerId ? String(e.customerId) : "",
		customerName: String(e.customerName || "Customer").trim(),
		telegram,
		phoneNo,
		originalDate: String(e.originalDate || "").trim(),
		morning: Number(e.morning) || 0,
		evening: Number(e.evening) || 0,
		morningWin: Number(e.morningWin) || 0,
		eveningWin: Number(e.eveningWin) || 0,
		gameX: Number(e.gameX) || 0,
		commission: Number(e.commission) || 0,
		advance: Number(e.advance) || 0,
		edited: Boolean(e.edited),
		editedAt: e.editedAt || null,
		createdAt: e.createdAt || new Date().toISOString(),
	};
}

export function createLedgerBackupPayload({ customers = [], entries = [] }) {
	const normalizedCustomers = (Array.isArray(customers) ? customers : [])
		.filter((c) => c && typeof c === "object")
		.map((c, idx) => normalizeCustomer(c, idx))
		.filter((c) => c.name.length > 0);

	const normalizedEntries = (Array.isArray(entries) ? entries : [])
		.filter((e) => e && typeof e === "object")
		.map((e, idx) => normalizeEntry(e, idx));

	return {
		app: "ledger",
		schemaVersion: BACKUP_SCHEMA_VERSION,
		exportedAt: new Date().toISOString(),
		counts: {
			customers: normalizedCustomers.length,
			entries: normalizedEntries.length,
		},
		customers: normalizedCustomers,
		entries: normalizedEntries,
	};
}

export function buildBackupFileName() {
	const stamp = new Date().toISOString().slice(0, 10);
	const uuid = crypto.randomUUID();
	return `ledger-backup-${stamp}-${uuid}.json`;
}

export async function exportBackupJsonFile({ customers = [], entries = [] }) {
	const payload = createLedgerBackupPayload({ customers, entries });
	const jsonStr = JSON.stringify(payload, null, 2);
	const fileName = buildBackupFileName();

	if (Capacitor.isNativePlatform()) {
		await Filesystem.writeFile({
			path: fileName,
			data: jsonStr,
			directory: Directory.Cache,
			encoding: Encoding.UTF8,
		});

		const { uri } = await Filesystem.getUri({
			path: fileName,
			directory: Directory.Cache,
		});

		await Share.share({
			title: fileName,
			text: `Ledger backup (${fileName})`,
			url: uri,
			dialogTitle: "Save or Share Ledger Backup",
		});

		return { payload, jsonStr, fileName, uri };
	}

	if (typeof document !== "undefined") {
		const blob = new Blob([jsonStr], { type: "application/json" });
		const url = URL.createObjectURL(blob);
		const link = document.createElement("a");
		link.href = url;
		link.download = fileName;
		document.body.appendChild(link);
		link.click();
		document.body.removeChild(link);
		setTimeout(() => URL.revokeObjectURL(url), 1000);
	}

	return { payload, jsonStr, fileName };
}

export function parseAndValidateBackupJson(rawText) {
	if (typeof rawText !== "string" || !rawText.trim()) {
		throw new Error("Backup file is empty");
	}

	let parsed;
	try {
		parsed = JSON.parse(rawText);
	} catch {
		throw new Error("Invalid JSON format");
	}

	if (!parsed || typeof parsed !== "object") {
		throw new Error("Invalid backup structure");
	}

	const rawCustomers = Array.isArray(parsed.customers)
		? parsed.customers
		: null;
	const rawEntries = Array.isArray(parsed.entries) ? parsed.entries : null;

	if (!rawCustomers || !rawEntries) {
		throw new Error("Backup must contain customers and entries arrays");
	}

	const customers = rawCustomers
		.filter((c) => c && typeof c === "object")
		.map((c, idx) => normalizeCustomer(c, idx))
		.filter((c) => c.name.length > 0);

	const entries = rawEntries
		.filter((e) => e && typeof e === "object")
		.map((e, idx) => normalizeEntry(e, idx));

	return {
		exportedAt: parsed.exportedAt || null,
		schemaVersion: Number(parsed.schemaVersion) || BACKUP_SCHEMA_VERSION,
		customers,
		entries,
	};
}
