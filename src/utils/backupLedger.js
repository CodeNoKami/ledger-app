import { Capacitor } from "@capacitor/core";
import { Filesystem, Directory, Encoding } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { getTodayISO } from "./ledgerCalc";

export const BACKUP_SCHEMA_VERSION = 4;

function normalizeCustomer(c = {}, idx = 0) {
	const telegram = String(c.telegram ?? c.handle ?? "").trim();
	const phoneNo = String(c.phoneNo ?? c.phone ?? "").trim();

	return {
		id: String(c.id || `cust-${Date.now()}-${idx}`),
		name: String(c.name || "").trim(),
		gameX: Number(c.gameX) || 0,
		commission: Number(c.commission) || 0,
		commission3d: Number(c.commission3d) || 0,
		gameX3d: Number(c.gameX3d) || 0,
		roundX3d: Number(c.roundX3d) || 0,
		telegram,
		phoneNo,
		syncVersion: c.syncVersion ?? c.sync_version ?? null,
		updatedAt: c.updatedAt || c.updated_at || new Date().toISOString(),
		deletedAt: c.deletedAt ?? c.deleted_at ?? null,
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
		updatedAt:
			e.updatedAt || e.updated_at || e.editedAt || new Date().toISOString(),
		deletedAt: e.deletedAt ?? e.deleted_at ?? null,
		syncVersion: e.syncVersion ?? e.sync_version ?? null,
	};
}

function normalize3dEntry(e = {}, idx = 0) {
	const telegram = String(
		e.telegram ?? e.customerHandle ?? e.handle ?? "",
	).trim();
	const phoneNo = String(e.phoneNo ?? e.customerPhone ?? e.phone ?? "").trim();

	return {
		id: String(e.id || `entry3d-${Date.now()}-${idx}`),
		customerId: e.customerId ? String(e.customerId) : "",
		customerName: String(e.customerName || "Customer").trim(),
		telegram,
		phoneNo,
		originalDate: String(e.originalDate || "").trim(),
		sale3d: Number(e.sale3d ?? e.sailing3d) || 0,
		directWin3d: Number(e.directWin3d ?? e.direct3d) || 0,
		roundWin3d: Number(e.roundWin3d ?? e.round3d) || 0,
		commission3d: Number(e.commission3d) || 0,
		gameX3d: Number(e.gameX3d ?? e.directX3d) || 0,
		roundX3d: Number(e.roundX3d) || 0,
		edited: Boolean(e.edited),
		editedAt: e.editedAt || null,
		createdAt: e.createdAt || new Date().toISOString(),
		updatedAt:
			e.updatedAt || e.updated_at || e.editedAt || new Date().toISOString(),
		deletedAt: e.deletedAt ?? e.deleted_at ?? null,
		syncVersion: e.syncVersion ?? e.sync_version ?? null,
	};
}

function normalizeSettlement(item = {}, idx = 0) {
	const now = new Date().toISOString();
	const entryId = item.entryId ?? item.entry_id;
	return {
		id: String(item.id || `settlement-${Date.now()}-${idx}`),
		customerId: item.customerId ? String(item.customerId) : "",
		entryId: entryId ? String(entryId) : null,
		amount: Number(item.amount) || 0,
		method: String(item.method || "cash"),
		note: String(item.note || ""),
		settledAt: item.settledAt || item.settled_at || now,
		updatedAt: item.updatedAt || item.updated_at || now,
		deletedAt: item.deletedAt ?? item.deleted_at ?? null,
		syncVersion: item.syncVersion ?? item.sync_version ?? null,
	};
}

function assertUniqueBackupIds(records, label) {
	const ids = new Set();
	for (const record of records) {
		if (ids.has(record.id)) {
			throw new Error(`Backup contains duplicate ${label} IDs`);
		}
		ids.add(record.id);
	}
}

function normalize3dMode(mode) {
	if (mode === "exclude" || mode === "only" || mode === "include") {
		return mode;
	}
	return "include";
}

function sortKeysDeep(value) {
	if (Array.isArray(value)) {
		return value.map(sortKeysDeep);
	}
	if (value && typeof value === "object") {
		return Object.keys(value)
			.sort()
			.reduce((acc, key) => {
				acc[key] = sortKeysDeep(value[key]);
				return acc;
			}, {});
	}
	return value;
}

async function computePayloadChecksum(payloadWithoutChecksum) {
	if (!globalThis.crypto?.subtle) {
		throw new Error(
			"Secure checksum verification is unavailable on this device",
		);
	}
	const canonicalJson = JSON.stringify(sortKeysDeep(payloadWithoutChecksum));
	const encoded = new TextEncoder().encode(canonicalJson);
	const digestBuffer = await globalThis.crypto.subtle.digest(
		"SHA-256",
		encoded,
	);
	return Array.from(new Uint8Array(digestBuffer))
		.map((b) => b.toString(16).padStart(2, "0"))
		.join("");
}

export function filterEntriesForExport(
	entries = [],
	{
		exportOption = "all",
		todayDate = getTodayISO(),
		startDate = "",
		endDate = "",
	} = {},
) {
	if (exportOption === "customers-only") {
		return [];
	}

	const list = Array.isArray(entries) ? entries : [];

	if (exportOption === "today") {
		const target = String(todayDate || getTodayISO()).slice(0, 10);
		return list.filter(
			(e) => String(e?.originalDate || "").slice(0, 10) === target,
		);
	}

	if (exportOption === "date-range") {
		const rawStart = String(startDate || "").slice(0, 10);
		const rawEnd = String(endDate || "").slice(0, 10);
		const minDate =
			rawStart && rawEnd && rawStart > rawEnd ? rawEnd : rawStart;
		const maxDate =
			rawStart && rawEnd && rawStart > rawEnd ? rawStart : rawEnd;

		return list.filter((e) => {
			const entryDate = String(e?.originalDate || "").slice(0, 10);
			if (!entryDate) return false;
			if (minDate && entryDate < minDate) return false;
			if (maxDate && entryDate > maxDate) return false;
			return true;
		});
	}

	return list;
}

export async function createLedgerBackupPayload({
	customers = [],
	entries = [],
	entries3d = [],
	settlements = [],
	noCustomer = false,
	mode3d = "include",
	exportOption = "all",
	todayDate = getTodayISO(),
	startDate = "",
	endDate = "",
} = {}) {
	const normalized3d = normalize3dMode(mode3d);
	const effectiveOption =
		(noCustomer || normalized3d === "only") &&
		exportOption === "customers-only"
			? "all"
			: exportOption;

	const includeCustomers = !noCustomer;
	const hasEntryScope = effectiveOption !== "customers-only";
	const include2dEntries = hasEntryScope && normalized3d !== "only";
	const include3dEntries = hasEntryScope && normalized3d !== "exclude";
	const includeSettlements = hasEntryScope;

	const normalizedCustomers = includeCustomers
		? (Array.isArray(customers) ? customers : [])
				.filter((c) => c && typeof c === "object")
				.map((c, idx) => normalizeCustomer(c, idx))
				.filter((c) => c.name.length > 0)
		: [];

	const filteredEntries = include2dEntries
		? filterEntriesForExport(entries, {
				exportOption: effectiveOption,
				todayDate,
				startDate,
				endDate,
		  })
		: [];

	const filtered3dEntries = include3dEntries
		? filterEntriesForExport(entries3d, {
				exportOption: effectiveOption,
				todayDate,
				startDate,
				endDate,
		  })
		: [];

	const normalizedEntries = filteredEntries
		.filter((e) => e && typeof e === "object")
		.map((e, idx) => normalizeEntry(e, idx));

	const normalized3dEntries = filtered3dEntries
		.filter((e) => e && typeof e === "object")
		.map((e, idx) => normalize3dEntry(e, idx));
	const filteredSettlements = includeSettlements
		? filterEntriesForExport(
				(Array.isArray(settlements) ? settlements : []).map((item) => ({
					...item,
					originalDate: item?.settledAt || item?.settled_at || "",
				})),
				{ exportOption: effectiveOption, todayDate, startDate, endDate },
		  )
		: [];
	const normalizedSettlements = filteredSettlements.map((item, idx) =>
		normalizeSettlement(item, idx),
	);

	const payload = {
		app: "ledger",
		schemaVersion: BACKUP_SCHEMA_VERSION,
		exportedAt: new Date().toISOString(),
		exportConfig: {
			noCustomer: Boolean(noCustomer),
			mode3d: normalized3d,
			includeCustomers,
			includeEntries: include2dEntries,
			include3dEntries,
			includeSettlements,
			option: effectiveOption,
			...(effectiveOption === "today"
				? { date: String(todayDate || getTodayISO()).slice(0, 10) }
				: {}),
			...(effectiveOption === "date-range"
				? {
						startDate: String(startDate || "").slice(0, 10),
						endDate: String(endDate || "").slice(0, 10),
				  }
				: {}),
		},
		counts: {
			customers: normalizedCustomers.length,
			entries: normalizedEntries.length,
			entries3d: normalized3dEntries.length,
			settlements: normalizedSettlements.length,
		},
	};

	if (includeCustomers) {
		payload.customers = normalizedCustomers;
	}
	if (include2dEntries) {
		payload.entries = normalizedEntries;
	}
	if (include3dEntries) {
		payload.entries3d = normalized3dEntries;
	}
	if (includeSettlements) {
		payload.settlements = normalizedSettlements;
	}

	payload.checksum = await computePayloadChecksum(payload);

	return payload;
}

export function buildBackupFileName(
	exportOption = "all",
	noCustomer = false,
	mode3d = "include",
) {
	const stamp = new Date().toISOString().slice(0, 10);
	const uuid = crypto.randomUUID();
	const optionSlug = exportOption || "all";
	const custSlug = noCustomer ? "-no-cust" : "";
	const mode3dSlug =
		mode3d === "only" ? "-3d-only" : mode3d === "exclude" ? "-no-3d" : "";
	return `ledger-backup-${optionSlug}${custSlug}${mode3dSlug}-${stamp}-${uuid}.json`;
}

export async function exportBackupJsonFile({
	customers = [],
	entries = [],
	entries3d = [],
	settlements = [],
	noCustomer = false,
	mode3d = "include",
	exportOption = "all",
	todayDate,
	startDate,
	endDate,
} = {}) {
	const normalized3d = normalize3dMode(mode3d);
	const effectiveOption =
		(noCustomer || normalized3d === "only") &&
		exportOption === "customers-only"
			? "all"
			: exportOption;

	const payload = await createLedgerBackupPayload({
		customers,
		entries,
		entries3d,
		settlements,
		noCustomer,
		mode3d: normalized3d,
		exportOption: effectiveOption,
		todayDate,
		startDate,
		endDate,
	});
	const jsonStr = JSON.stringify(payload, null, 2);
	const fileName = buildBackupFileName(
		effectiveOption,
		noCustomer,
		normalized3d,
	);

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

export async function parseAndValidateBackupJson(rawText) {
	if (typeof rawText !== "string" || !rawText.trim()) {
		throw new Error("Backup file is empty");
	}

	let parsed;
	try {
		parsed = JSON.parse(rawText);
	} catch {
		throw new Error("Invalid JSON format");
	}

	if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
		throw new Error("Invalid backup file structure");
	}

	if (parsed.app !== "ledger") {
		throw new Error("Only backups exported from Ledger app are supported");
	}

	const version = Number(parsed.schemaVersion);
	if (
		!Number.isInteger(version) ||
		(version !== 2 && version !== 3 && version !== BACKUP_SCHEMA_VERSION)
	) {
		throw new Error(
			`Unsupported backup schema version: ${
				parsed.schemaVersion ?? "unknown"
			}`,
		);
	}

	if (
		!parsed.exportConfig ||
		typeof parsed.exportConfig !== "object" ||
		Array.isArray(parsed.exportConfig) ||
		!parsed.counts ||
		typeof parsed.counts !== "object" ||
		Array.isArray(parsed.counts)
	) {
		throw new Error("Invalid or corrupted Ledger backup metadata");
	}

	if (
		typeof parsed.checksum !== "string" ||
		!/^[a-f0-9]{64}$/i.test(parsed.checksum)
	) {
		throw new Error("Backup checksum is missing or invalid");
	}

	const { checksum: providedChecksum, ...payloadWithoutChecksum } = parsed;
	const expectedChecksum = await computePayloadChecksum(
		payloadWithoutChecksum,
	);

	if (providedChecksum.toLowerCase() !== expectedChecksum.toLowerCase()) {
		throw new Error(
			"Backup file has been modified or corrupted (checksum mismatch)",
		);
	}

	const hasCustomers = Array.isArray(parsed.customers);
	const hasEntries = Array.isArray(parsed.entries);
	const hasEntries3d = Array.isArray(parsed.entries3d);
	for (const type of ["customers", "entries", "entries3d", "settlements"]) {
		if (parsed[type] !== undefined && !Array.isArray(parsed[type])) {
			throw new Error(`Backup ${type} data is not an array`);
		}
	}
	const actualCounts = {
		customers: hasCustomers ? parsed.customers.length : 0,
		entries: hasEntries ? parsed.entries.length : 0,
		entries3d: hasEntries3d ? parsed.entries3d.length : 0,
		settlements: Array.isArray(parsed.settlements) ? parsed.settlements.length : 0,
	};

	for (const type of ["customers", "entries", "entries3d", "settlements"]) {
		const hasCount = Object.prototype.hasOwnProperty.call(
			parsed.counts,
			type,
		);
		if (version === BACKUP_SCHEMA_VERSION && type !== "settlements" && !hasCount) {
			throw new Error(`Backup metadata is missing the ${type} count`);
		}
		if (hasCount) {
			const declaredCount = Number(parsed.counts[type]);
			if (
				!Number.isInteger(declaredCount) ||
				declaredCount < 0 ||
				declaredCount !== actualCounts[type]
			) {
				throw new Error(
					`Backup ${type} count does not match its records`,
				);
			}
		}
	}

	if (!hasCustomers && !hasEntries && !hasEntries3d && !Array.isArray(parsed.settlements)) {
		throw new Error("Backup must contain customers or entries data");
	}

	for (const [type, records, hasRecords] of [
		["customers", parsed.customers, hasCustomers],
		["2D entry", parsed.entries, hasEntries],
		["3D entry", parsed.entries3d, hasEntries3d],
		["settlement", parsed.settlements, Array.isArray(parsed.settlements)],
	]) {
		if (
			hasRecords &&
			records.some(
				(record) =>
					!record || typeof record !== "object" || Array.isArray(record),
			)
		) {
			throw new Error(`Backup contains an invalid ${type} record`);
		}
	}

	if (parsed.exportConfig.includeCustomers && !hasCustomers) {
		throw new Error(
			"Backup metadata expects customers data, but it is missing",
		);
	}

	if (parsed.exportConfig.includeEntries && !hasEntries) {
		throw new Error(
			"Backup metadata expects 2D entries data, but it is missing",
		);
	}

	if (parsed.exportConfig.include3dEntries && !hasEntries3d) {
		throw new Error(
			"Backup metadata expects 3D entries data, but it is missing",
		);
	}

	const customers = hasCustomers
		? parsed.customers
				.map((c, idx) => normalizeCustomer(c, idx))
				.filter((c) => c.name.length > 0)
		: [];

	const entries = hasEntries
		? parsed.entries
				.map((e, idx) => normalizeEntry(e, idx))
		: [];

	const entries3d = hasEntries3d
		? parsed.entries3d
				.map((e, idx) => normalize3dEntry(e, idx))
		: [];
	const hasSettlements = Array.isArray(parsed.settlements);
	const settlements = hasSettlements
		? parsed.settlements.map((item, idx) => normalizeSettlement(item, idx))
		: [];

	if (
		hasCustomers &&
		customers.length === 0 &&
		Number(parsed.counts.customers) > 0
	) {
		throw new Error("Customer records in backup file are invalid");
	}

	if (
		customers.length !== actualCounts.customers ||
		entries.length !== actualCounts.entries ||
		entries3d.length !== actualCounts.entries3d
	) {
		throw new Error("Backup contains records that could not be imported");
	}
	assertUniqueBackupIds(customers, "customer");
	assertUniqueBackupIds(entries, "2D entry");
	assertUniqueBackupIds(entries3d, "3D entry");
	assertUniqueBackupIds(settlements, "settlement");

	return {
		app: parsed.app,
		exportedAt: parsed.exportedAt || null,
		schemaVersion: version,
		hasCustomers,
		hasEntries,
		hasEntries3d,
		hasSettlements,
		counts: {
			customers: customers.length,
			entries: entries.length,
			entries3d: entries3d.length,
			settlements: settlements.length,
		},
		customers,
		entries,
		entries3d,
		settlements,
	};
}
