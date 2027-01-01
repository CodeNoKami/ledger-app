import { Capacitor } from "@capacitor/core";
import { CapacitorSQLite, SQLiteConnection } from "@capacitor-community/sqlite";
import { v4 as uuidv4 } from "uuid";
import { calcEntryResult, getTodayISO } from "../utils/ledgerCalc";
import { calc3dEntryResult } from "../utils/ledger3dCalc";
import { DEFAULT_FONT_PRESET_KEY } from "../utils/fontPresets";
import {
	DEFAULT_ENTRY_EDIT_LOCK_DURATION,
	normalizeEntryEditLockDuration,
} from "../utils/entryEditLock";
import {
	getStorageItemWithLegacyMigration,
	removeStorageItemAndLegacy,
} from "../utils/legacyStorage";

const sqlite = new SQLiteConnection(CapacitorSQLite);
const DB_NAME = "ledger_app_db";
const DB_VERSION = 6;
const BATCH_CHUNK_SIZE = 500;
const LEDGER_WRITE_DRAIN_TIMEOUT_MS = 30000;

const WEB_KEYS = {
	CUSTOMERS: "pure_lg_ledger_customers_v2",
	ENTRIES: "pure_lg_ledger_entries_v2",
	ENTRIES_3D: "pure_lg_ledger_entries_3d_v1",
	SETTLEMENTS: "pure_lg_ledger_settlements_v1",
	PURGE_TOMBSTONES: "pure_lg_ledger_purge_tombstones_v1",
	DRAFTS: "pure_lg_ledger_drafts_v1",
	SETTINGS: "pure_lg_ledger_settings_v2",
};

const PURGE_ENTITY_TABLES = {
	customers: "customers",
	entries: "entries",
	entries3d: "entries_3d",
	settlements: "settlements",
};

function nowISO() {
	return new Date().toISOString();
}

export const DEFAULT_CUSTOMERS = [
	{
		id: uuidv4(),
		name: "Ko Min",
		gameX: 80,
		commission: 10,
		commission3d: 0,
		gameX3d: 0,
		roundX3d: 0,
		telegram: "@komin_80",
		phoneNo: "",
		updatedAt: nowISO(),
		deletedAt: null,
	},
	{
		id: uuidv4(),
		name: "Ma Aye",
		gameX: 85,
		commission: 12,
		commission3d: 0,
		gameX3d: 0,
		roundX3d: 0,
		telegram: "@maaye_85",
		phoneNo: "",
		updatedAt: nowISO(),
		deletedAt: null,
	},
];

export function createDefaultEntries(customers = DEFAULT_CUSTOMERS) {
	const first = customers[0] || {
		id: uuidv4(),
		name: "Ko Min",
		gameX: 80,
		commission: 10,
		telegram: "@komin_80",
		phoneNo: "",
	};
	const ts = nowISO();
	return [
		{
			id: uuidv4(),
			customerId: first.id,
			customerName: first.name,
			telegram: first.telegram || "",
			phoneNo: first.phoneNo || "",
			originalDate: getTodayISO(),
			createdAt: ts,
			updatedAt: ts,
			deletedAt: null,
			morning: 120000,
			evening: 180000,
			morningWin: 500,
			eveningWin: 1000,
			gameX: first.gameX,
			commission: first.commission,
			advance: 15000,
			edited: false,
			editedAt: null,
		},
	];
}

export function createDefault3dEntries(customers = DEFAULT_CUSTOMERS) {
	const first = customers[0] || {
		id: uuidv4(),
		name: "Ko Min",
		commission3d: 15,
		gameX3d: 500,
		roundX3d: 10,
		telegram: "@komin_80",
		phoneNo: "",
	};
	const ts = nowISO();
	return [
		{
			id: uuidv4(),
			customerId: first.id,
			customerName: first.name,
			telegram: first.telegram || "",
			phoneNo: first.phoneNo || "",
			originalDate: getTodayISO(),
			createdAt: ts,
			updatedAt: ts,
			deletedAt: null,
			sale3d: 50000,
			directWin3d: 0,
			roundWin3d: 0,
			commission3d: Number(first.commission3d) || 0,
			gameX3d: Number(first.gameX3d) || 0,
			roundX3d: Number(first.roundX3d) || 0,
			edited: false,
			editedAt: null,
		},
	];
}

let dbConn = null;
let initPromise = null;
let nativeSchemaReady = false;
let ledgerWritePauseCount = 0;
let activeLedgerWrites = 0;
let activeLedgerTransactions = 0;
const ledgerIdleWaiters = new Set();
const ledgerWriteResumeWaiters = new Set();
const guardedConnections = new WeakMap();

function notifyLedgerIdle() {
	if (activeLedgerWrites !== 0 || activeLedgerTransactions !== 0) return;
	for (const resolve of ledgerIdleWaiters) resolve();
	ledgerIdleWaiters.clear();
}

function waitForLedgerWriteResume() {
	if (!ledgerWritePauseCount) return Promise.resolve();
	return new Promise((resolve) => ledgerWriteResumeWaiters.add(resolve));
}

function notifyLedgerWriteResumed() {
	if (ledgerWritePauseCount) return;
	for (const resolve of ledgerWriteResumeWaiters) resolve();
	ledgerWriteResumeWaiters.clear();
}

function waitForLedgerIdle() {
	if (activeLedgerWrites === 0 && activeLedgerTransactions === 0) {
		return Promise.resolve();
	}

	return new Promise((resolve, reject) => {
		const finish = () => {
			clearTimeout(timeout);
			resolve();
		};
		const timeout = setTimeout(() => {
			ledgerIdleWaiters.delete(finish);
			reject(
				new Error("Timed out waiting for active ledger writes to finish"),
			);
		}, LEDGER_WRITE_DRAIN_TIMEOUT_MS);
		ledgerIdleWaiters.add(finish);
	});
}

function guardNativeLedgerConnection(connection) {
	const existing = guardedConnections.get(connection);
	if (existing) return existing;

	// Hold native writes until OTA reloads can safely wait for active work.
	const state = { transactionActive: false };
	const guarded = new Proxy(connection, {
		get(target, property) {
			const method = Reflect.get(target, property, target);
			if (typeof method !== "function") return method;
			const invoke = method.bind(target);

			if (property === "beginTransaction") {
				return async (...args) => {
					while (ledgerWritePauseCount && !state.transactionActive) {
						await waitForLedgerWriteResume();
					}
					state.transactionActive = true;
					activeLedgerTransactions += 1;
					try {
						return await invoke(...args);
					} catch (error) {
						state.transactionActive = false;
						activeLedgerTransactions -= 1;
						notifyLedgerIdle();
						throw error;
					}
				};
			}

			if (
				property === "commitTransaction" ||
				property === "rollbackTransaction"
			) {
				return async (...args) => {
					const result = await invoke(...args);
					if (state.transactionActive) {
						state.transactionActive = false;
						activeLedgerTransactions -= 1;
						notifyLedgerIdle();
					}
					return result;
				};
			}

			if (
				property === "run" ||
				property === "execute" ||
				property === "executeSet"
			) {
				return async (...args) => {
					while (
						ledgerWritePauseCount &&
						!state.transactionActive
					) {
						await waitForLedgerWriteResume();
					}
					activeLedgerWrites += 1;
					try {
						return await invoke(...args);
					} finally {
						activeLedgerWrites -= 1;
						notifyLedgerIdle();
					}
				};
			}

			return invoke;
		},
	});
	guardedConnections.set(connection, guarded);
	return guarded;
}

export async function pauseLedgerDbWrites() {
	ledgerWritePauseCount += 1;
	try {
		await waitForLedgerIdle();
	} catch (error) {
		ledgerWritePauseCount -= 1;
		notifyLedgerWriteResumed();
		throw error;
	}

	let released = false;
	return () => {
		if (released) return;
		released = true;
		ledgerWritePauseCount -= 1;
		notifyLedgerWriteResumed();
	};
}

function createLedgerDbError(code, stage, message, cause) {
	const causeMessage = cause?.message || (cause ? String(cause) : "");
	const error = new Error(
		causeMessage && !message.includes(causeMessage)
			? `${message}: ${causeMessage}`
			: message,
		{ cause },
	);
	error.code = code;
	error.stage = stage;
	return error;
}

function recordLedgerDiagnostic(code, stage, error) {
	const diagnostic = {
		code,
		stage,
		name: error?.name || "Error",
		message: error?.message || String(error),
		stack: error?.stack || null,
		at: nowISO(),
	};
	globalThis.__ledgerDiagnostics = {
		...(globalThis.__ledgerDiagnostics || {}),
		latest: diagnostic,
	};
	console.error(`Ledger diagnostic [${code}/${stage}]`, error);
	return diagnostic;
}

function isNativeSQLiteAvailable() {
	return Capacitor.isNativePlatform();
}

function readWeb(key, fallback) {
	let raw;
	try {
		raw = getStorageItemWithLegacyMigration(key);
		return raw ? JSON.parse(raw) : fallback;
	} catch (error) {
		const quarantineKey = `${key}__quarantine_${Date.now()}`;
		try {
			if (raw !== null && raw !== undefined) {
				localStorage.setItem(quarantineKey, raw);
				localStorage.removeItem(key);
			}
		} catch (quarantineError) {
			recordLedgerDiagnostic(
				"WEB_STORAGE_QUARANTINE_FAILED",
				"query",
				quarantineError,
			);
		}
		recordLedgerDiagnostic("WEB_STORAGE_JSON_INVALID", "query", error);
		return fallback;
	}
}

function writeWeb(key, val) {
	try {
		localStorage.setItem(key, JSON.stringify(val));
	} catch (error) {
		console.error(`Error writing to localStorage for key ${key}:`, error);
		throw createLedgerDbError(
			"WEB_DB_WRITE_FAILED",
			"query",
			`Could not persist ${key}`,
			error,
		);
	}
}

function writeWebTransaction(stagedValues) {
	const entries = Object.entries(stagedValues);
	const previous = new Map(
		entries.map(([key]) => [key, localStorage.getItem(key)]),
	);
	const tempKeys = new Map(
		entries.map(([key]) => [
			key,
			`${key}__restore_stage_${Date.now()}_${Math.random()
				.toString(36)
				.slice(2)}`,
		]),
	);

	try {
		for (const [key, value] of entries) {
			localStorage.setItem(tempKeys.get(key), JSON.stringify(value));
		}
		for (const [key] of entries) {
			localStorage.setItem(key, localStorage.getItem(tempKeys.get(key)));
		}
	} catch (error) {
		for (const [key, value] of previous) {
			if (value === null) {
				localStorage.removeItem(key);
			} else {
				localStorage.setItem(key, value);
			}
		}
		throw createLedgerDbError(
			"WEB_DB_RESTORE_FAILED",
			"restore",
			"Could not commit staged restore",
			error,
		);
	} finally {
		for (const tempKey of tempKeys.values()) {
			localStorage.removeItem(tempKey);
		}
	}
}

async function addMissingColumns(db, tableName, columns) {
	const info = await db.query(`PRAGMA table_info(${tableName})`);
	const existingCols = new Set((info.values || []).map((c) => c.name));
	for (const { name, ddl } of columns) {
		if (!existingCols.has(name)) {
			await db.execute(`ALTER TABLE ${tableName} ADD COLUMN ${ddl}`);
		}
	}
}

async function ensureColumnsAndIndexes(db) {
	await addMissingColumns(db, "customers", [
		{ name: "phone_no", ddl: "phone_no TEXT DEFAULT ''" },
		{ name: "commission_3d", ddl: "commission_3d REAL NOT NULL DEFAULT 0" },
		{ name: "game_x_3d", ddl: "game_x_3d REAL NOT NULL DEFAULT 0" },
		{ name: "round_x_3d", ddl: "round_x_3d REAL NOT NULL DEFAULT 0" },
		{ name: "updated_at", ddl: "updated_at TEXT DEFAULT ''" },
		{ name: "deleted_at", ddl: "deleted_at TEXT" },
		{ name: "sync_version", ddl: "sync_version TEXT" },
	]);

	await addMissingColumns(db, "entries", [
		{ name: "phone_no", ddl: "phone_no TEXT DEFAULT ''" },
		{ name: "created_at", ddl: "created_at TEXT DEFAULT ''" },
		{ name: "updated_at", ddl: "updated_at TEXT DEFAULT ''" },
		{ name: "deleted_at", ddl: "deleted_at TEXT" },
		{ name: "sync_version", ddl: "sync_version TEXT" },
	]);

	await addMissingColumns(db, "entries_3d", [
		{ name: "phone_no", ddl: "phone_no TEXT DEFAULT ''" },
		{ name: "created_at", ddl: "created_at TEXT DEFAULT ''" },
		{ name: "updated_at", ddl: "updated_at TEXT DEFAULT ''" },
		{ name: "deleted_at", ddl: "deleted_at TEXT" },
		{ name: "sync_version", ddl: "sync_version TEXT" },
		{ name: "sale_3d", ddl: "sale_3d REAL NOT NULL DEFAULT 0" },
		{ name: "direct_win_3d", ddl: "direct_win_3d REAL NOT NULL DEFAULT 0" },
		{ name: "round_win_3d", ddl: "round_win_3d REAL NOT NULL DEFAULT 0" },
		{ name: "commission_3d", ddl: "commission_3d REAL NOT NULL DEFAULT 0" },
		{ name: "game_x_3d", ddl: "game_x_3d REAL NOT NULL DEFAULT 0" },
		{ name: "round_x_3d", ddl: "round_x_3d REAL NOT NULL DEFAULT 0" },
		{ name: "edited", ddl: "edited INTEGER NOT NULL DEFAULT 0" },
		{ name: "edited_at", ddl: "edited_at TEXT" },
	]);

	await addMissingColumns(db, "settlements", [
		{ name: "customer_id", ddl: "customer_id TEXT NOT NULL DEFAULT ''" },
		{ name: "entry_id", ddl: "entry_id TEXT" },
		{ name: "amount", ddl: "amount REAL NOT NULL DEFAULT 0" },
		{ name: "method", ddl: "method TEXT NOT NULL DEFAULT 'cash'" },
		{ name: "note", ddl: "note TEXT NOT NULL DEFAULT ''" },
		{ name: "settled_at", ddl: "settled_at TEXT NOT NULL DEFAULT ''" },
		{ name: "updated_at", ddl: "updated_at TEXT NOT NULL DEFAULT ''" },
		{ name: "deleted_at", ddl: "deleted_at TEXT" },
		{ name: "sync_version", ddl: "sync_version TEXT" },
	]);

	await db.execute(`
		CREATE INDEX IF NOT EXISTS idx_customers_updated ON customers(updated_at);
		CREATE INDEX IF NOT EXISTS idx_customers_deleted ON customers(deleted_at);
		CREATE INDEX IF NOT EXISTS idx_entries_date ON entries(original_date);
		CREATE INDEX IF NOT EXISTS idx_entries_updated ON entries(updated_at);
		CREATE INDEX IF NOT EXISTS idx_entries_deleted ON entries(deleted_at);
		CREATE INDEX IF NOT EXISTS idx_entries_3d_date ON entries_3d(original_date);
		CREATE INDEX IF NOT EXISTS idx_entries_3d_updated ON entries_3d(updated_at);
		CREATE INDEX IF NOT EXISTS idx_entries_3d_deleted ON entries_3d(deleted_at);
		CREATE INDEX IF NOT EXISTS idx_settlements_customer ON settlements(customer_id);
		CREATE INDEX IF NOT EXISTS idx_settlements_entry ON settlements(entry_id);
		CREATE INDEX IF NOT EXISTS idx_settlements_date ON settlements(settled_at);
		CREATE INDEX IF NOT EXISTS idx_settlements_updated ON settlements(updated_at);
		CREATE INDEX IF NOT EXISTS idx_settlements_deleted ON settlements(deleted_at);
	`);
}

async function ensureSchemaVersion(db) {
	const result = await db.query("PRAGMA user_version");
	const currentVersion = Number(result.values?.[0]?.user_version || 0);
	if (currentVersion < DB_VERSION) {
		await db.execute(`PRAGMA user_version = ${DB_VERSION}`);
	}
}

function normalizeCustomer(customer = {}) {
	const ts = nowISO();
	return {
		id: customer.id || uuidv4(),
		name: customer.name || "",
		gameX: Number(customer.gameX) || 0,
		commission: Number(customer.commission) || 0,
		commission3d: Number(customer.commission3d) || 0,
		gameX3d: Number(customer.gameX3d) || 0,
		roundX3d: Number(customer.roundX3d) || 0,
		telegram: customer.telegram || "",
		phoneNo: customer.phoneNo || "",
		updatedAt: customer.updatedAt || customer.updated_at || ts,
		deletedAt: customer.deletedAt ?? customer.deleted_at ?? null,
		syncVersion: customer.syncVersion ?? customer.sync_version ?? null,
	};
}

function parseSyncVersion(value) {
	if (value === null || value === undefined) return null;
	if (typeof value === "number") {
		return Number.isFinite(value) && value >= 0 ? value : null;
	}
	const trimmed = String(value).trim();
	if (!trimmed) return null;
	if (/^\d+$/.test(trimmed)) {
		const numeric = Number(trimmed);
		return Number.isFinite(numeric) && numeric >= 0 ? numeric : null;
	}
	const parsed = Date.parse(trimmed);
	return Number.isFinite(parsed) ? parsed : null;
}

function toNumericSyncVersion(value) {
	return parseSyncVersion(value);
}

function nextSyncVersion(existingVersion) {
	const existing = toNumericSyncVersion(existingVersion);
	const now = Date.now();
	return existing === null ? now : Math.max(now, existing + 1);
}

function cascadeWebSettlementsForDeletedEntries(
	entries,
	entries3d,
	settlements,
) {
	const deletedAtByEntryId = new Map();
	for (const entry of [...entries, ...entries3d]) {
		if (entry?.id && entry.deletedAt) {
			deletedAtByEntryId.set(entry.id, entry.deletedAt);
		}
	}

	let changed = false;
	const nextSettlements = settlements.map((rawSettlement) => {
		const settlement = normalizeSettlement(rawSettlement);
		const deletedAt = settlement.entryId
			? deletedAtByEntryId.get(settlement.entryId)
			: null;
		if (!deletedAt || settlement.deletedAt) return settlement;

		changed = true;
		return {
			...settlement,
			deletedAt,
			updatedAt: deletedAt,
			syncVersion: nextSyncVersion(settlement.syncVersion),
		};
	});

	return { settlements: nextSettlements, changed };
}

function stageWebSettlementCascade(stagedValues) {
	const result = cascadeWebSettlementsForDeletedEntries(
		stagedValues[WEB_KEYS.ENTRIES] ??
			readWeb(WEB_KEYS.ENTRIES, []).map(normalizeEntry),
		stagedValues[WEB_KEYS.ENTRIES_3D] ??
			readWeb(WEB_KEYS.ENTRIES_3D, []).map(normalize3dEntry),
		stagedValues[WEB_KEYS.SETTLEMENTS] ??
			readWeb(WEB_KEYS.SETTLEMENTS, []).map(normalizeSettlement),
	);
	if (result.changed) {
		stagedValues[WEB_KEYS.SETTLEMENTS] = result.settlements;
	}
}

async function softDeleteSettlementsForDeletedEntries(db) {
	const result = await db.query(`
		SELECT s.id, s.sync_version, COALESCE(e.deleted_at, e3.deleted_at) AS entry_deleted_at
		FROM settlements s
		LEFT JOIN entries e ON e.id = s.entry_id
		LEFT JOIN entries_3d e3 ON e3.id = s.entry_id
		WHERE s.deleted_at IS NULL
			AND s.entry_id IS NOT NULL
			AND TRIM(s.entry_id) <> ''
			AND (e.deleted_at IS NOT NULL OR e3.deleted_at IS NOT NULL)
	`);

	for (const settlement of result.values || []) {
		await db.run(
			`UPDATE settlements
			SET deleted_at = ?, updated_at = ?, sync_version = ?
			WHERE id = ? AND deleted_at IS NULL`,
			[
				settlement.entry_deleted_at,
				settlement.entry_deleted_at,
				nextSyncVersion(settlement.sync_version),
				settlement.id,
			],
		);
	}
}

async function withNativeLedgerTransaction(db, operation) {
	await db.beginTransaction();
	try {
		const result = await operation();
		await db.commitTransaction();
		return result;
	} catch (error) {
		try {
			await db.rollbackTransaction();
		} catch (rollbackError) {
			recordLedgerDiagnostic(
				"NATIVE_DB_DELETE_ROLLBACK_FAILED",
				"delete",
				rollbackError,
			);
		}
		throw error;
	}
}

function purgeTombstoneKey(tombstone) {
	return `${tombstone.entityType}:${tombstone.entityId}`;
}

function purgeTombstoneWins(next, previous) {
	if (!previous) return true;
	const nextVersion = toNumericSyncVersion(next.syncVersion);
	const previousVersion = toNumericSyncVersion(previous.syncVersion);
	if (
		nextVersion !== null &&
		previousVersion !== null &&
		nextVersion !== previousVersion
	) {
		return nextVersion > previousVersion;
	}
	return Date.parse(next.purgedAt) >= Date.parse(previous.purgedAt);
}

function purgeTombstoneDeletesRecord(tombstone, record) {
	const purgeVersion = toNumericSyncVersion(tombstone.syncVersion);
	const recordVersion = toNumericSyncVersion(
		record.syncVersion ?? record.sync_version,
	);
	if (
		purgeVersion !== null &&
		recordVersion !== null &&
		purgeVersion !== recordVersion
	) {
		return purgeVersion > recordVersion;
	}
	const recordTime =
		Date.parse(
			record.updatedAt ||
				record.updated_at ||
				record.deletedAt ||
				record.deleted_at ||
				0,
		) || 0;
	return (Date.parse(tombstone.purgedAt) || 0) >= recordTime;
}

function mergePurgeTombstones(existing, incoming) {
	const byKey = new Map(
		existing.map((raw) => {
			const tombstone = normalizePurgeTombstone(raw);
			return [purgeTombstoneKey(tombstone), tombstone];
		}),
	);
	for (const raw of incoming) {
		const tombstone = normalizePurgeTombstone(raw);
		const key = purgeTombstoneKey(tombstone);
		const previous = byKey.get(key);
		if (purgeTombstoneWins(tombstone, previous)) {
			byKey.set(key, tombstone);
		}
	}
	return Array.from(byKey.values());
}

function makePurgeTombstone(entityType, entityId, entityVersion, previous) {
	const versions = [
		toNumericSyncVersion(entityVersion),
		toNumericSyncVersion(previous?.syncVersion ?? previous?.sync_version),
	].filter((version) => version !== null);
	return {
		entityType,
		entityId: String(entityId),
		purgedAt: nowISO(),
		syncVersion: nextSyncVersion(
			versions.length ? Math.max(...versions) : null,
		),
	};
}

function applyWebPurgeTombstones(stagedValues, incoming = []) {
	const existing = (
		stagedValues[WEB_KEYS.PURGE_TOMBSTONES] ??
		readWeb(WEB_KEYS.PURGE_TOMBSTONES, [])
	).map(normalizePurgeTombstone);
	const tombstones = mergePurgeTombstones(existing, incoming);
	stagedValues[WEB_KEYS.PURGE_TOMBSTONES] = tombstones;

	for (const [entityType, storageKey, normalizeRecord] of [
		["customers", WEB_KEYS.CUSTOMERS, normalizeCustomer],
		["entries", WEB_KEYS.ENTRIES, normalizeEntry],
		["entries3d", WEB_KEYS.ENTRIES_3D, normalize3dEntry],
		["settlements", WEB_KEYS.SETTLEMENTS, normalizeSettlement],
	]) {
		const records = (
			stagedValues[storageKey] ?? readWeb(storageKey, [])
		).map(normalizeRecord);
		const purgesById = new Map(
			tombstones
				.filter((item) => item.entityType === entityType)
				.map((item) => [item.entityId, item]),
		);
		const nextRecords = records.filter((record) => {
			const tombstone = purgesById.get(record.id);
			return !tombstone || !purgeTombstoneDeletesRecord(tombstone, record);
		});
		if (nextRecords.length !== records.length) {
			stagedValues[storageKey] = nextRecords;
		}
	}
}

async function applyNativePurgeTombstones(db, incoming = []) {
	const result = await db.query(
		"SELECT entity_type, entity_id, purged_at, sync_version FROM purge_tombstones",
	);
	const existing = (result.values || []).map(normalizePurgeTombstone);
	const existingByKey = new Map(
		existing.map((item) => [purgeTombstoneKey(item), item]),
	);
	const incomingWinners = [];
	for (const rawTombstone of incoming) {
		const tombstone = normalizePurgeTombstone(rawTombstone);
		const key = purgeTombstoneKey(tombstone);
		const previous = existingByKey.get(key);
		if (purgeTombstoneWins(tombstone, previous)) {
			existingByKey.set(key, tombstone);
			incomingWinners.push(tombstone);
		}
	}
	if (incomingWinners.length) {
		await runChunkedSet(
			db,
			`INSERT OR REPLACE INTO purge_tombstones (
				entity_type, entity_id, purged_at, sync_version
			) VALUES (?, ?, ?, ?)`,
			incomingWinners,
			(item) => [
				item.entityType,
				item.entityId,
				item.purgedAt,
				item.syncVersion,
			],
		);
	}

	const tombstones = Array.from(existingByKey.values());
	for (const [entityType, table] of Object.entries(PURGE_ENTITY_TABLES)) {
		const typeTombstones = tombstones.filter(
			(item) => item.entityType === entityType,
		);
		if (!typeTombstones.length) continue;
		const rows = await db.query(
			`SELECT id, updated_at, deleted_at, sync_version FROM ${table}`,
		);
		const recordsById = new Map(
			(rows.values || []).map((record) => [String(record.id), record]),
		);
		const toDelete = typeTombstones.filter((tombstone) => {
			const record = recordsById.get(tombstone.entityId);
			return record && purgeTombstoneDeletesRecord(tombstone, record);
		});
		if (toDelete.length) {
			await runChunkedSet(
				db,
				`DELETE FROM ${table} WHERE id = ?`,
				toDelete,
				(item) => [item.entityId],
			);
		}
	}
}

function hardDeleteWebRecord(entityType, entityId, storageKey, normalizeRecord) {
	const id = String(entityId);
	const records = readWeb(storageKey, []).map(normalizeRecord);
	const allTombstones = readWeb(WEB_KEYS.PURGE_TOMBSTONES, []).map(
		normalizePurgeTombstone,
	);
	const previousPurge = allTombstones.find(
		(item) => item.entityType === entityType && item.entityId === id,
	);
	const record = records.find((item) => String(item.id) === id);
	const tombstone = makePurgeTombstone(
		entityType,
		id,
		record?.syncVersion,
		previousPurge,
	);
	writeWebTransaction({
		[storageKey]: records.filter((item) => String(item.id) !== id),
		[WEB_KEYS.PURGE_TOMBSTONES]: mergePurgeTombstones(
			allTombstones,
			[tombstone],
		),
	});
}

async function hardDeleteNativeRecord(db, entityType, entityId) {
	const table = PURGE_ENTITY_TABLES[entityType];
	await withNativeLedgerTransaction(db, async () => {
		const recordResult = await db.query(
			`SELECT sync_version FROM ${table} WHERE id = ?`,
			[entityId],
		);
		const previousResult = await db.query(
			`SELECT purged_at, sync_version FROM purge_tombstones
			WHERE entity_type = ? AND entity_id = ?`,
			[entityType, String(entityId)],
		);
		const tombstone = makePurgeTombstone(
			entityType,
			entityId,
			recordResult.values?.[0]?.sync_version,
			previousResult.values?.[0],
		);
		await db.run(
			`INSERT OR REPLACE INTO purge_tombstones (
				entity_type, entity_id, purged_at, sync_version
			) VALUES (?, ?, ?, ?)`,
			[
				tombstone.entityType,
				tombstone.entityId,
				tombstone.purgedAt,
				tombstone.syncVersion,
			],
		);
		await db.run(`DELETE FROM ${table} WHERE id = ?`, [entityId]);
	});
}

function resolveIncomingSyncVersion(incomingVersion, rawVersion) {
	return (
		toNumericSyncVersion(incomingVersion) ??
		toNumericSyncVersion(rawVersion) ??
		null
	);
}

function resolveRestoredSyncVersion(incomingSyncVersion, rawVersion) {
	return (
		toNumericSyncVersion(incomingSyncVersion) ??
		toNumericSyncVersion(rawVersion) ??
		null
	);
}

function normalizeEntry(entry = {}) {
	const ts = nowISO();
	const createdAt =
		entry.createdAt || entry.created_at || entry.originalDate || ts;
	return {
		id: entry.id || uuidv4(),
		customerId: entry.customerId || "",
		customerName: entry.customerName || "Customer",
		telegram: entry.telegram || "",
		phoneNo: entry.phoneNo || "",
		originalDate: entry.originalDate || getTodayISO(),
		createdAt,
		updatedAt:
			entry.updatedAt || entry.updated_at || entry.editedAt || createdAt,
		deletedAt: entry.deletedAt ?? entry.deleted_at ?? null,
		morning: Number(entry.morning) || 0,
		evening: Number(entry.evening) || 0,
		morningWin: Number(entry.morningWin) || 0,
		eveningWin: Number(entry.eveningWin) || 0,
		gameX: Number(entry.gameX) || 0,
		commission: Number(entry.commission) || 0,
		advance: Number(entry.advance) || 0,
		edited: Boolean(entry.edited),
		editedAt: entry.editedAt || null,
		syncVersion: entry.syncVersion ?? entry.sync_version ?? null,
	};
}

function normalize3dEntry(entry = {}) {
	const ts = nowISO();
	const createdAt =
		entry.createdAt || entry.created_at || entry.originalDate || ts;
	return {
		id: entry.id || uuidv4(),
		customerId: entry.customerId || "",
		customerName: entry.customerName || "Customer",
		telegram: entry.telegram || "",
		phoneNo: entry.phoneNo || "",
		originalDate: entry.originalDate || getTodayISO(),
		createdAt,
		updatedAt:
			entry.updatedAt || entry.updated_at || entry.editedAt || createdAt,
		deletedAt: entry.deletedAt ?? entry.deleted_at ?? null,
		sale3d: Number(entry.sale3d ?? entry.sailing3d) || 0,
		directWin3d: Number(entry.directWin3d ?? entry.direct3d) || 0,
		roundWin3d: Number(entry.roundWin3d ?? entry.round3d) || 0,
		commission3d: Number(entry.commission3d) || 0,
		gameX3d: Number(entry.gameX3d ?? entry.directX3d) || 0,
		roundX3d: Number(entry.roundX3d) || 0,
		edited: Boolean(entry.edited),
		editedAt: entry.editedAt || null,
		syncVersion: entry.syncVersion ?? entry.sync_version ?? null,
	};
}

function normalizeSettlement(settlement = {}) {
	const ts = nowISO();
	const entryId = settlement.entryId ?? settlement.entry_id;
	return {
		id: settlement.id || uuidv4(),
		customerId: settlement.customerId || settlement.customer_id || "",
		entryId: entryId ? String(entryId) : null,
		amount: Number(settlement.amount) || 0,
		method: String(settlement.method || "cash"),
		note: String(settlement.note || ""),
		settledAt: settlement.settledAt || settlement.settled_at || ts,
		updatedAt: settlement.updatedAt || settlement.updated_at || ts,
		deletedAt: settlement.deletedAt ?? settlement.deleted_at ?? null,
		syncVersion: settlement.syncVersion ?? settlement.sync_version ?? null,
	};
}

function normalizePurgeTombstone(tombstone = {}) {
	const entityType = String(
		tombstone.entityType ?? tombstone.entity_type ?? "",
	);
	const entityId = String(tombstone.entityId ?? tombstone.entity_id ?? "");
	const purgedAt = String(tombstone.purgedAt ?? tombstone.purged_at ?? "");
	if (
		!Object.prototype.hasOwnProperty.call(PURGE_ENTITY_TABLES, entityType) ||
		!entityId.trim() ||
		!Number.isFinite(Date.parse(purgedAt))
	) {
		throw createLedgerDbError(
			"PURGE_TOMBSTONE_INVALID",
			"restore",
			"Invalid purge tombstone",
		);
	}
	return {
		entityType,
		entityId,
		purgedAt,
		syncVersion: tombstone.syncVersion ?? tombstone.sync_version ?? null,
	};
}

function customerToValues(item) {
	return [
		item.id,
		item.name,
		item.gameX,
		item.commission,
		item.commission3d,
		item.gameX3d,
		item.roundX3d,
		item.telegram,
		item.phoneNo,
		item.updatedAt,
		item.deletedAt,
		item.syncVersion,
	];
}

function entryToValues(item) {
	return [
		item.id,
		item.customerId,
		item.customerName,
		item.telegram,
		item.phoneNo,
		item.originalDate,
		item.createdAt,
		item.updatedAt,
		item.deletedAt,
		item.morning,
		item.evening,
		item.morningWin,
		item.eveningWin,
		item.gameX,
		item.commission,
		item.advance,
		item.edited ? 1 : 0,
		item.editedAt,
		item.syncVersion,
	];
}

function entry3dToValues(item) {
	return [
		item.id,
		item.customerId,
		item.customerName,
		item.telegram,
		item.phoneNo,
		item.originalDate,
		item.createdAt,
		item.updatedAt,
		item.deletedAt,
		item.sale3d,
		item.directWin3d,
		item.roundWin3d,
		item.commission3d,
		item.gameX3d,
		item.roundX3d,
		item.edited ? 1 : 0,
		item.editedAt,
		item.syncVersion,
	];
}

function settlementToValues(item) {
	return [
		item.id,
		item.customerId,
		item.entryId,
		item.amount,
		item.method,
		item.note,
		item.settledAt,
		item.updatedAt,
		item.deletedAt,
		item.syncVersion,
	];
}

async function runChunkedSet(
	db,
	statement,
	items,
	toValues,
	chunkSize = BATCH_CHUNK_SIZE,
) {
	for (let i = 0; i < items.length; i += chunkSize) {
		const slice = items.slice(i, i + chunkSize);
		const set = slice.map((item) => ({
			statement,
			values: toValues(item),
		}));
		await db.executeSet(set, false);
	}
}

async function createNativeLedgerConnection() {
	const consistency = await sqlite.checkConnectionsConsistency();
	const isConn = (await sqlite.isConnection(DB_NAME, false)).result;

	if (consistency.result && isConn) {
		return sqlite.retrieveConnection(DB_NAME, false);
	}
	if (isConn) {
		await sqlite.closeConnection(DB_NAME, false);
	}

	const databaseExists = await sqlite.isDatabase(DB_NAME);
	const encrypted = databaseExists.result
		? (await sqlite.isDatabaseEncrypted(DB_NAME)).result
		: false;
	return sqlite.createConnection(
		DB_NAME,
		encrypted,
		encrypted ? "secret" : "no-encryption",
		DB_VERSION,
		false,
	);
}

async function openAndInitializeNativeSchema(conn) {
	try {
		await conn.open();
	} catch (error) {
		throw createLedgerDbError(
			"NATIVE_DB_OPEN_FAILED",
			"open",
			"Could not open the ledger database",
			error,
		);
	}

	const schema = `
		CREATE TABLE IF NOT EXISTS customers (
			id TEXT PRIMARY KEY NOT NULL,
			name TEXT NOT NULL,
			game_x REAL NOT NULL DEFAULT 0,
			commission REAL NOT NULL DEFAULT 0,
			commission_3d REAL NOT NULL DEFAULT 0,
			game_x_3d REAL NOT NULL DEFAULT 0,
			round_x_3d REAL NOT NULL DEFAULT 0,
			telegram TEXT DEFAULT '',
			phone_no TEXT DEFAULT '',
			updated_at TEXT DEFAULT '',
			deleted_at TEXT,
			sync_version TEXT
		);

		CREATE TABLE IF NOT EXISTS entries (
			id TEXT PRIMARY KEY NOT NULL,
			customer_id TEXT,
			customer_name TEXT NOT NULL,
			telegram TEXT DEFAULT '',
			phone_no TEXT DEFAULT '',
			original_date TEXT NOT NULL,
			created_at TEXT DEFAULT '',
			updated_at TEXT DEFAULT '',
			deleted_at TEXT,
			morning REAL NOT NULL DEFAULT 0,
			evening REAL NOT NULL DEFAULT 0,
			morning_win REAL NOT NULL DEFAULT 0,
			evening_win REAL NOT NULL DEFAULT 0,
			game_x REAL NOT NULL DEFAULT 0,
			commission REAL NOT NULL DEFAULT 0,
			advance REAL NOT NULL DEFAULT 0,
			edited INTEGER NOT NULL DEFAULT 0,
			edited_at TEXT,
			sync_version TEXT
		);

		CREATE TABLE IF NOT EXISTS entries_3d (
			id TEXT PRIMARY KEY NOT NULL,
			customer_id TEXT,
			customer_name TEXT NOT NULL,
			telegram TEXT DEFAULT '',
			phone_no TEXT DEFAULT '',
			original_date TEXT NOT NULL,
			created_at TEXT DEFAULT '',
			updated_at TEXT DEFAULT '',
			deleted_at TEXT,
			sale_3d REAL NOT NULL DEFAULT 0,
			direct_win_3d REAL NOT NULL DEFAULT 0,
			round_win_3d REAL NOT NULL DEFAULT 0,
			commission_3d REAL NOT NULL DEFAULT 0,
			game_x_3d REAL NOT NULL DEFAULT 0,
			round_x_3d REAL NOT NULL DEFAULT 0,
			edited INTEGER NOT NULL DEFAULT 0,
			edited_at TEXT,
			sync_version TEXT
		);

		CREATE TABLE IF NOT EXISTS settlements (
			id TEXT PRIMARY KEY NOT NULL,
			customer_id TEXT NOT NULL DEFAULT '',
			entry_id TEXT,
			amount REAL NOT NULL DEFAULT 0,
			method TEXT NOT NULL DEFAULT 'cash',
			note TEXT NOT NULL DEFAULT '',
			settled_at TEXT NOT NULL,
			updated_at TEXT NOT NULL,
			deleted_at TEXT,
			sync_version TEXT
		);

		CREATE TABLE IF NOT EXISTS purge_tombstones (
			entity_type TEXT NOT NULL,
			entity_id TEXT NOT NULL,
			purged_at TEXT NOT NULL,
			sync_version TEXT,
			PRIMARY KEY (entity_type, entity_id)
		);

		CREATE TABLE IF NOT EXISTS drafts (
			id TEXT PRIMARY KEY NOT NULL,
			kind TEXT NOT NULL CHECK (kind IN ('2d', '3d')),
			payload_json TEXT NOT NULL,
			updated_at TEXT NOT NULL
		);
	`;

	try {
		await conn.execute(schema);
		await ensureColumnsAndIndexes(conn);
		await ensureSchemaVersion(conn);
	} catch (error) {
		throw createLedgerDbError(
			"NATIVE_DB_MIGRATE_FAILED",
			"migrate",
			"Could not migrate the ledger database",
			error,
		);
	}

	let countRes;
	try {
		countRes = await conn.query("SELECT COUNT(*) as cnt FROM customers");
	} catch (error) {
		throw createLedgerDbError(
			"NATIVE_DB_QUERY_FAILED",
			"query",
			"Could not read the ledger database",
			error,
		);
	}
	const count = countRes.values?.[0]?.cnt || 0;
	if (count === 0) {
		try {
			await runChunkedSet(
				conn,
				`INSERT OR REPLACE INTO customers (
				id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at, sync_version
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				DEFAULT_CUSTOMERS.map(normalizeCustomer),
				customerToValues,
			);
		} catch (error) {
			throw createLedgerDbError(
				"NATIVE_DB_QUERY_FAILED",
				"query",
				"Could not initialize ledger customers",
				error,
			);
		}
	}

	return conn;
}

async function resetAndReopenNativeLedgerDB(error, stage) {
	recordLedgerDiagnostic("NATIVE_DB_CONNECTION_RESET", stage, error);
	let staleConn = dbConn;
	dbConn = null;
	nativeSchemaReady = false;

	try {
		if (!staleConn && (await sqlite.isConnection(DB_NAME, false)).result) {
			staleConn = await sqlite.retrieveConnection(DB_NAME, false);
		}
		if (
			stage === "open" &&
			staleConn &&
			(await sqlite.isDatabase(DB_NAME)).result
		) {
			await staleConn.delete();
		}
	} catch (cleanupError) {
		recordLedgerDiagnostic(
			"NATIVE_DB_RECOVERY_CLEANUP_FAILED",
			"open",
			cleanupError,
		);
	}

	try {
		if (staleConn) await staleConn.close();
	} catch (closeError) {
		recordLedgerDiagnostic(
			"NATIVE_DB_CONNECTION_CLOSE_FAILED",
			"open",
			closeError,
		);
	}
	try {
		if ((await sqlite.isConnection(DB_NAME, false)).result) {
			await sqlite.closeConnection(DB_NAME, false);
		}
	} catch (closeError) {
		recordLedgerDiagnostic(
			"NATIVE_DB_CONNECTION_CLOSE_FAILED",
			"open",
			closeError,
		);
	}

	try {
		const freshConn = guardNativeLedgerConnection(
			await createNativeLedgerConnection(),
		);
		await openAndInitializeNativeSchema(freshConn);
		dbConn = freshConn;
		nativeSchemaReady = true;
		return freshConn;
	} catch (recoveryError) {
		dbConn = null;
		nativeSchemaReady = false;
		recordLedgerDiagnostic(
			"NATIVE_DB_RECOVERY_FAILED",
			stage,
			recoveryError,
		);
		const reportedError =
			error?.code && error?.stage
				? error
				: createLedgerDbError(
						"NATIVE_DB_OPEN_FAILED",
						stage,
						"Could not open the ledger database",
						error,
				  );
		reportedError.message = `${reportedError.message}; recovery attempt failed: ${
			recoveryError?.stack || recoveryError?.message || String(recoveryError)
		}`;
		throw reportedError;
	}
}

async function initializeNativeLedgerDB() {
	if (dbConn && nativeSchemaReady) {
		try {
			await dbConn.query("SELECT 1 AS connection_ok");
			return dbConn;
		} catch (error) {
			return resetAndReopenNativeLedgerDB(error, "query");
		}
	}

	try {
		const conn = guardNativeLedgerConnection(
			dbConn || (await createNativeLedgerConnection()),
		);
		await openAndInitializeNativeSchema(conn);
		dbConn = conn;
		nativeSchemaReady = true;
		return conn;
	} catch (error) {
		const stage = error?.stage || "open";
		return resetAndReopenNativeLedgerDB(error, stage);
	}
}

export function clearLedgerDbCache() {
	dbConn = null;
	initPromise = null;
	nativeSchemaReady = false;
}

export async function initLedgerDB() {
	if (!isNativeSQLiteAvailable()) {
		const existingCust = readWeb(WEB_KEYS.CUSTOMERS, null);
		if (!existingCust) {
			writeWeb(WEB_KEYS.CUSTOMERS, DEFAULT_CUSTOMERS);
		}
		const existingEntries = readWeb(WEB_KEYS.ENTRIES, null);
		if (!existingEntries) {
			writeWeb(
				WEB_KEYS.ENTRIES,
				createDefaultEntries(existingCust || DEFAULT_CUSTOMERS),
			);
		}
		const existing3d = readWeb(WEB_KEYS.ENTRIES_3D, null);
		if (!existing3d) {
			writeWeb(WEB_KEYS.ENTRIES_3D, []);
		}
		if (!readWeb(WEB_KEYS.SETTLEMENTS, null)) {
			writeWeb(WEB_KEYS.SETTLEMENTS, []);
		}
		return null;
	}

	if (initPromise) return initPromise;

	initPromise = (async () => {
		try {
			return await initializeNativeLedgerDB();
		} catch (error) {
			const code = error?.code || "NATIVE_DB_INIT_FAILED";
			const stage = error?.stage || "init";
			recordLedgerDiagnostic(code, stage, error);
			dbConn = null;
			nativeSchemaReady = false;
			throw error?.code && error?.stage
				? error
				: createLedgerDbError(
						code,
						stage,
						"Could not open the ledger database. Retry or restore from a backup.",
						error,
				  );
		}
	})();

	try {
		return await initPromise;
	} finally {
		initPromise = null;
	}
}

export async function resetLedgerDatabase() {
	if (!isNativeSQLiteAvailable()) {
		try {
			for (const key of [
				WEB_KEYS.CUSTOMERS,
				WEB_KEYS.ENTRIES,
				WEB_KEYS.ENTRIES_3D,
				WEB_KEYS.SETTLEMENTS,
			]) {
				removeStorageItemAndLegacy(key);
			}
		} catch (error) {
			recordLedgerDiagnostic("WEB_DB_RESET_FAILED", "init", error);
			throw createLedgerDbError(
				"WEB_DB_RESET_FAILED",
				"init",
				"Could not clear local ledger data",
				error,
			);
		}
		return initLedgerDB();
	}

	let staleConn = dbConn;
	dbConn = null;
	nativeSchemaReady = false;
	try {
		if (!staleConn && (await sqlite.isConnection(DB_NAME, false)).result) {
			staleConn = await sqlite.retrieveConnection(DB_NAME, false);
		}
	} catch (error) {
		recordLedgerDiagnostic(
			"NATIVE_DB_CONNECTION_CLOSE_FAILED",
			"open",
			error,
		);
	}
	try {
		if (staleConn) await staleConn.close();
	} catch (error) {
		recordLedgerDiagnostic(
			"NATIVE_DB_CONNECTION_CLOSE_FAILED",
			"open",
			error,
		);
	}
	try {
		if (
			staleConn &&
			(await sqlite.isDatabase(DB_NAME)).result
		) {
			await staleConn.delete();
		}
	} catch (error) {
		recordLedgerDiagnostic("NATIVE_DB_RESET_FAILED", "open", error);
		throw createLedgerDbError(
			"NATIVE_DB_RESET_FAILED",
			"open",
			"Could not delete the local ledger database",
			error,
		);
	}
	try {
		if ((await sqlite.isConnection(DB_NAME, false)).result) {
			await sqlite.closeConnection(DB_NAME, false);
		}
	} catch (error) {
		recordLedgerDiagnostic(
			"NATIVE_DB_CONNECTION_CLOSE_FAILED",
			"open",
			error,
		);
	}
	return initLedgerDB();
}

export async function getCustomers({ includeDeleted = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.CUSTOMERS, DEFAULT_CUSTOMERS).map(
			normalizeCustomer,
		);
		return includeDeleted ? list : list.filter((c) => !c.deletedAt);
	}
	const db = await initLedgerDB();
	const sql = includeDeleted
		? "SELECT * FROM customers ORDER BY name ASC"
		: "SELECT * FROM customers WHERE deleted_at IS NULL ORDER BY name ASC";
	let res;
	try {
		res = await db.query(sql);
	} catch (error) {
		throw createLedgerDbError(
			"NATIVE_DB_QUERY_FAILED",
			"query",
			"Could not load customers",
			error,
		);
	}
	return (res.values || []).map((row) =>
		normalizeCustomer({
			id: row.id,
			name: row.name,
			gameX: row.game_x,
			commission: row.commission,
			commission3d: row.commission_3d,
			gameX3d: row.game_x_3d,
			roundX3d: row.round_x_3d,
			telegram: row.telegram,
			phoneNo: row.phone_no,
			updatedAt: row.updated_at,
			deletedAt: row.deleted_at,
			syncVersion: row.sync_version,
		}),
	);
}

export async function upsertCustomer(customer) {
	const item = normalizeCustomer({
		...customer,
		updatedAt: nowISO(),
		syncVersion: nextSyncVersion(customer.syncVersion),
	});

	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.CUSTOMERS, []).map(normalizeCustomer);
		const idx = list.findIndex((c) => c.id === item.id);
		if (idx >= 0) list[idx] = item;
		else list.push(item);
		writeWeb(WEB_KEYS.CUSTOMERS, list);
		return item;
	}

	const db = await initLedgerDB();
	await db.run(
		`INSERT OR REPLACE INTO customers (
			id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at, sync_version
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		customerToValues(item),
	);
	return item;
}

export async function deleteCustomerById(id, { hard = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.CUSTOMERS, []).map(normalizeCustomer);
		if (hard) {
			hardDeleteWebRecord(
				"customers",
				id,
				WEB_KEYS.CUSTOMERS,
				normalizeCustomer,
			);
			return;
		}
		const ts = nowISO();
		writeWeb(
			WEB_KEYS.CUSTOMERS,
			list.map((c) =>
				c.id === id
					? {
							...c,
							deletedAt: ts,
							updatedAt: ts,
							syncVersion: nextSyncVersion(c.syncVersion),
						}
					: c,
			),
		);
		return;
	}
	const db = await initLedgerDB();
	if (hard) {
		await hardDeleteNativeRecord(db, "customers", id);
		return;
	}
	const ts = nowISO();
	await db.run(
		"UPDATE customers SET deleted_at = ?, updated_at = ?, sync_version = ? WHERE id = ?",
		[ts, ts, nextSyncVersion(), id],
	);
}

export async function deleteAllCustomers() {
	const ts = nowISO();
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.CUSTOMERS, []).map(normalizeCustomer);
		writeWeb(
			WEB_KEYS.CUSTOMERS,
			list.map((customer) => ({
				...customer,
				deletedAt: customer.deletedAt || ts,
				updatedAt: ts,
				syncVersion: nextSyncVersion(customer.syncVersion),
			})),
		);
		return;
	}
	const db = await initLedgerDB();
	await db.run(
		"UPDATE customers SET deleted_at = COALESCE(deleted_at, ?), updated_at = ?, sync_version = ?",
		[ts, ts, nextSyncVersion()],
	);
}

// --- 2D ENTRIES ---
export async function getEntries({ includeDeleted = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES, []).map(normalizeEntry);
		return includeDeleted ? list : list.filter((e) => !e.deletedAt);
	}
	const db = await initLedgerDB();
	const sql = includeDeleted
		? "SELECT * FROM entries ORDER BY rowid DESC"
		: "SELECT * FROM entries WHERE deleted_at IS NULL ORDER BY rowid DESC";
	let res;
	try {
		res = await db.query(sql);
	} catch (error) {
		throw createLedgerDbError(
			"NATIVE_DB_QUERY_FAILED",
			"query",
			"Could not load entries",
			error,
		);
	}
	return (res.values || []).map((row) =>
		normalizeEntry({
			id: row.id,
			customerId: row.customer_id,
			customerName: row.customer_name,
			telegram: row.telegram,
			phoneNo: row.phone_no,
			originalDate: row.original_date,
			createdAt: row.created_at || row.original_date,
			updatedAt: row.updated_at || row.created_at || row.original_date,
			deletedAt: row.deleted_at,
			syncVersion: row.sync_version,
			morning: row.morning,
			evening: row.evening,
			morningWin: row.morning_win,
			eveningWin: row.evening_win,
			gameX: row.game_x,
			commission: row.commission,
			advance: row.advance,
			edited: Boolean(row.edited),
			editedAt: row.edited_at || null,
		}),
	);
}

export async function upsertEntry(entry) {
	const item = normalizeEntry({
		...entry,
		updatedAt: nowISO(),
		syncVersion: nextSyncVersion(entry.syncVersion),
	});

	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES, []).map(normalizeEntry);
		const idx = list.findIndex((e) => e.id === item.id);
		if (idx >= 0) list[idx] = item;
		else list.unshift(item);
		writeWeb(WEB_KEYS.ENTRIES, list);
		return item;
	}

	const db = await initLedgerDB();
	await db.run(
		`INSERT OR REPLACE INTO entries (
			id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
			morning, evening, morning_win, evening_win,
			game_x, commission, advance,
			edited, edited_at, sync_version
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		entryToValues(item),
	);
	return item;
}

export async function deleteEntryById(id, { hard = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES, []).map(normalizeEntry);
		if (hard) {
			hardDeleteWebRecord(
				"entries",
				id,
				WEB_KEYS.ENTRIES,
				normalizeEntry,
			);
			return;
		}
		const ts = nowISO();
		const stagedValues = {
			[WEB_KEYS.ENTRIES]: list.map((e) =>
				e.id === id
					? {
							...e,
							deletedAt: ts,
							updatedAt: ts,
							syncVersion: nextSyncVersion(e.syncVersion),
						}
					: e,
			),
		};
		stageWebSettlementCascade(stagedValues);
		writeWebTransaction(stagedValues);
		return;
	}
	const db = await initLedgerDB();
	if (hard) {
		await hardDeleteNativeRecord(db, "entries", id);
		return;
	}
	const ts = nowISO();
	await withNativeLedgerTransaction(db, async () => {
		await db.run(
			"UPDATE entries SET deleted_at = ?, updated_at = ?, sync_version = ? WHERE id = ?",
			[ts, ts, nextSyncVersion(), id],
		);
		await softDeleteSettlementsForDeletedEntries(db);
	});
}

export async function deleteAllEntries() {
	const ts = nowISO();
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES, []).map(normalizeEntry);
		const stagedValues = {
			[WEB_KEYS.ENTRIES]: list.map((entry) => ({
				...entry,
				deletedAt: entry.deletedAt || ts,
				updatedAt: ts,
				syncVersion: nextSyncVersion(entry.syncVersion),
			})),
		};
		stageWebSettlementCascade(stagedValues);
		writeWebTransaction(stagedValues);
		return;
	}
	const db = await initLedgerDB();
	await withNativeLedgerTransaction(db, async () => {
		await db.run(
			"UPDATE entries SET deleted_at = COALESCE(deleted_at, ?), updated_at = ?, sync_version = ?",
			[ts, ts, nextSyncVersion()],
		);
		await softDeleteSettlementsForDeletedEntries(db);
	});
}

// --- 3D ENTRIES (STANDALONE) ---
export async function get3dEntries({ includeDeleted = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES_3D, []).map(normalize3dEntry);
		return includeDeleted ? list : list.filter((e) => !e.deletedAt);
	}
	const db = await initLedgerDB();
	const sql = includeDeleted
		? "SELECT * FROM entries_3d ORDER BY rowid DESC"
		: "SELECT * FROM entries_3d WHERE deleted_at IS NULL ORDER BY rowid DESC";
	let res;
	try {
		res = await db.query(sql);
	} catch (error) {
		throw createLedgerDbError(
			"NATIVE_DB_QUERY_FAILED",
			"query",
			"Could not load 3D entries",
			error,
		);
	}
	return (res.values || []).map((row) =>
		normalize3dEntry({
			id: row.id,
			customerId: row.customer_id,
			customerName: row.customer_name,
			telegram: row.telegram,
			phoneNo: row.phone_no,
			originalDate: row.original_date,
			createdAt: row.created_at || row.original_date,
			updatedAt: row.updated_at || row.created_at || row.original_date,
			deletedAt: row.deleted_at,
			syncVersion: row.sync_version,
			sale3d: row.sale_3d,
			directWin3d: row.direct_win_3d,
			roundWin3d: row.round_win_3d,
			commission3d: row.commission_3d,
			gameX3d: row.game_x_3d,
			roundX3d: row.round_x_3d,
			edited: Boolean(row.edited),
			editedAt: row.edited_at || null,
		}),
	);
}

export async function upsert3dEntry(entry) {
	const item = normalize3dEntry({
		...entry,
		updatedAt: nowISO(),
		syncVersion: nextSyncVersion(entry.syncVersion),
	});

	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES_3D, []).map(normalize3dEntry);
		const idx = list.findIndex((e) => e.id === item.id);
		if (idx >= 0) list[idx] = item;
		else list.unshift(item);
		writeWeb(WEB_KEYS.ENTRIES_3D, list);
		return item;
	}

	const db = await initLedgerDB();
	await db.run(
		`INSERT OR REPLACE INTO entries_3d (
			id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
			sale_3d, direct_win_3d, round_win_3d, commission_3d, game_x_3d, round_x_3d,
			edited, edited_at, sync_version
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		entry3dToValues(item),
	);
	return item;
}

export async function delete3dEntryById(id, { hard = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES_3D, []).map(normalize3dEntry);
		if (hard) {
			hardDeleteWebRecord(
				"entries3d",
				id,
				WEB_KEYS.ENTRIES_3D,
				normalize3dEntry,
			);
			return;
		}
		const ts = nowISO();
		const stagedValues = {
			[WEB_KEYS.ENTRIES_3D]: list.map((e) =>
				e.id === id
					? {
							...e,
							deletedAt: ts,
							updatedAt: ts,
							syncVersion: nextSyncVersion(e.syncVersion),
						}
					: e,
			),
		};
		stageWebSettlementCascade(stagedValues);
		writeWebTransaction(stagedValues);
		return;
	}
	const db = await initLedgerDB();
	if (hard) {
		await hardDeleteNativeRecord(db, "entries3d", id);
		return;
	}
	const ts = nowISO();
	await withNativeLedgerTransaction(db, async () => {
		await db.run(
			"UPDATE entries_3d SET deleted_at = ?, updated_at = ?, sync_version = ? WHERE id = ?",
			[ts, ts, nextSyncVersion(), id],
		);
		await softDeleteSettlementsForDeletedEntries(db);
	});
}

export async function deleteAll3dEntries() {
	const ts = nowISO();
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES_3D, []).map(normalize3dEntry);
		const stagedValues = {
			[WEB_KEYS.ENTRIES_3D]: list.map((entry) => ({
				...entry,
				deletedAt: entry.deletedAt || ts,
				updatedAt: ts,
				syncVersion: nextSyncVersion(entry.syncVersion),
			})),
		};
		stageWebSettlementCascade(stagedValues);
		writeWebTransaction(stagedValues);
		return;
	}
	const db = await initLedgerDB();
	await withNativeLedgerTransaction(db, async () => {
		await db.run(
			"UPDATE entries_3d SET deleted_at = COALESCE(deleted_at, ?), updated_at = ?, sync_version = ?",
			[ts, ts, nextSyncVersion()],
		);
		await softDeleteSettlementsForDeletedEntries(db);
	});
}

export async function getSettlements({ includeDeleted = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.SETTLEMENTS, []).map(normalizeSettlement);
		return includeDeleted ? list : list.filter((item) => !item.deletedAt);
	}
	const db = await initLedgerDB();
	const result = await db.query(
		includeDeleted
			? "SELECT * FROM settlements ORDER BY settled_at DESC"
			: "SELECT * FROM settlements WHERE deleted_at IS NULL ORDER BY settled_at DESC",
	);
	return (result.values || []).map((row) =>
		normalizeSettlement({
			id: row.id,
			customer_id: row.customer_id,
			entry_id: row.entry_id,
			amount: row.amount,
			method: row.method,
			note: row.note,
			settled_at: row.settled_at,
			updated_at: row.updated_at,
			deleted_at: row.deleted_at,
			sync_version: row.sync_version,
		}),
	);
}

export async function getPurgeTombstones() {
	if (!isNativeSQLiteAvailable()) {
		return readWeb(WEB_KEYS.PURGE_TOMBSTONES, []).map(
			normalizePurgeTombstone,
		);
	}
	const db = await initLedgerDB();
	const result = await db.query(
		"SELECT entity_type, entity_id, purged_at, sync_version FROM purge_tombstones ORDER BY purged_at ASC",
	);
	return (result.values || []).map(normalizePurgeTombstone);
}

export async function upsertSettlement(settlement) {
	const item = normalizeSettlement({
		...settlement,
		updatedAt: nowISO(),
		syncVersion: nextSyncVersion(settlement.syncVersion),
	});
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.SETTLEMENTS, []).map(normalizeSettlement);
		const index = list.findIndex((record) => record.id === item.id);
		if (index >= 0) list[index] = item;
		else list.unshift(item);
		writeWeb(WEB_KEYS.SETTLEMENTS, list);
		return item;
	}
	const db = await initLedgerDB();
	await db.run(
		`INSERT OR REPLACE INTO settlements (
			id, customer_id, entry_id, amount, method, note, settled_at, updated_at, deleted_at, sync_version
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		settlementToValues(item),
	);
	return item;
}

export async function deleteSettlementById(id, { hard = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.SETTLEMENTS, []).map(normalizeSettlement);
		if (hard) {
			hardDeleteWebRecord(
				"settlements",
				id,
				WEB_KEYS.SETTLEMENTS,
				normalizeSettlement,
			);
			return;
		}
		const timestamp = nowISO();
		writeWeb(
			WEB_KEYS.SETTLEMENTS,
			list.map((item) =>
				item.id === id
					? {
							...item,
							deletedAt: timestamp,
							updatedAt: timestamp,
							syncVersion: nextSyncVersion(item.syncVersion),
						}
					: item,
			),
		);
		return;
	}
	const db = await initLedgerDB();
	if (hard) {
		await hardDeleteNativeRecord(db, "settlements", id);
		return;
	}
	const timestamp = nowISO();
	await db.run(
		"UPDATE settlements SET deleted_at = ?, updated_at = ?, sync_version = ? WHERE id = ?",
		[timestamp, timestamp, nextSyncVersion(), id],
	);
}

const jsRoundToHundredSql = (expression) =>
	`CASE WHEN (${expression}) >= 0
		THEN CAST((${expression}) / 100.0 + 0.5 AS INTEGER) * 100
		ELSE -CAST(ABS((${expression}) / 100.0) + 0.4999999999999999 AS INTEGER) * 100
	END`;

function buildAnalyticsResult(records) {
	const balances = records
		.map((item) => ({
			...item,
			balance: item.net2d + item.net3d - item.settled,
		}))
		.sort((left, right) => right.balance - left.balance);
	const net2d = balances.reduce((sum, item) => sum + item.net2d, 0);
	const net3d = balances.reduce((sum, item) => sum + item.net3d, 0);
	const totalSettled = balances.reduce((sum, item) => sum + item.settled, 0);
	const positiveDue = balances.reduce(
		(sum, item) => sum + Math.max(0, item.net2d + item.net3d),
		0,
	);
	return {
		net2d,
		net3d,
		totalSettled,
		settlementRate:
			positiveDue > 0
				? Math.min(100, (totalSettled / positiveDue) * 100)
				: 0,
		unpaidTotal: balances.reduce(
			(sum, item) => sum + Math.max(0, item.balance),
			0,
		),
		balances,
		topBalances: balances.filter((item) => item.balance > 0).slice(0, 5),
	};
}

export async function getLedgerAnalytics({ startDate = "", endDate = "" } = {}) {
	const rangeStart = String(startDate || "").slice(0, 10);
	const rangeEnd = String(endDate || "").slice(0, 10);
	if (!isNativeSQLiteAvailable()) {
		const [customers, entries, entries3d, settlements] = await Promise.all([
			getCustomers(),
			getEntries(),
			get3dEntries(),
			getSettlements(),
		]);
		const inRange = (date) => {
			const day = String(date || "").slice(0, 10);
			return (!rangeStart || day >= rangeStart) && (!rangeEnd || day <= rangeEnd);
		};
		const byCustomer = new Map(
			customers.map((customer) => [
				customer.id,
				{
					customerId: customer.id,
					name: customer.name,
					net2d: 0,
					net3d: 0,
					settled: 0,
					lastActivityAt: null,
				},
			]),
		);
		const ensureCustomer = (customerId, name = "") => {
			const key = customerId || `name:${name}`;
			if (!byCustomer.has(key)) {
				byCustomer.set(key, {
					customerId,
					name: name || "Customer",
					net2d: 0,
					net3d: 0,
					settled: 0,
					lastActivityAt: null,
				});
			}
			return byCustomer.get(key);
		};
		for (const entry of entries) {
			if (inRange(entry.originalDate)) {
				const item = ensureCustomer(entry.customerId, entry.customerName);
				item.net2d += calcEntryResult(entry);
				if (entry.originalDate > (item.lastActivityAt || "")) {
					item.lastActivityAt = entry.originalDate;
				}
			}
		}
		for (const entry of entries3d) {
			if (inRange(entry.originalDate)) {
				const item = ensureCustomer(entry.customerId, entry.customerName);
				item.net3d += calc3dEntryResult(entry);
				if (entry.originalDate > (item.lastActivityAt || "")) {
					item.lastActivityAt = entry.originalDate;
				}
			}
		}
		for (const settlement of settlements) {
			if (inRange(settlement.settledAt)) {
				const item = ensureCustomer(settlement.customerId);
				item.settled += settlement.amount;
				if (settlement.settledAt > (item.lastActivityAt || "")) {
					item.lastActivityAt = settlement.settledAt;
				}
			}
		}
		return buildAnalyticsResult(Array.from(byCustomer.values()));
	}

	const db = await initLedgerDB();
	const dateFilter = (column) =>
		`(? = '' OR substr(${column}, 1, 10) >= ?) AND (? = '' OR substr(${column}, 1, 10) <= ?)`;
	const bindings = [rangeStart, rangeStart, rangeEnd, rangeEnd];
	const raw2d =
		"((morning + evening) - (morning + evening) * commission / 100.0) - ((morning_win + evening_win) * game_x)";
	const rounded2d = jsRoundToHundredSql(raw2d);
	const net2d = `CASE WHEN advance <> 0 THEN ${jsRoundToHundredSql(`(${rounded2d}) + advance`)} ELSE ${rounded2d} END`;
	const raw3d =
		"(sale_3d - sale_3d * commission_3d / 100.0) - (direct_win_3d * game_x_3d) - (round_win_3d * round_x_3d)";
	const [twoD, threeD, paymentTotals] = await Promise.all([
		db.query(
			`SELECT customer_id AS customerId, customer_name AS name, SUM(${net2d}) AS net, MAX(original_date) AS lastActivityAt
			 FROM entries WHERE deleted_at IS NULL AND ${dateFilter("original_date")}
			 GROUP BY customer_id, customer_name`,
			bindings,
		),
		db.query(
			`SELECT customer_id AS customerId, customer_name AS name, SUM(${jsRoundToHundredSql(raw3d)}) AS net, MAX(original_date) AS lastActivityAt
			 FROM entries_3d WHERE deleted_at IS NULL AND ${dateFilter("original_date")}
			 GROUP BY customer_id, customer_name`,
			bindings,
		),
		db.query(
			`SELECT customer_id AS customerId, SUM(amount) AS settled, MAX(settled_at) AS lastActivityAt
			 FROM settlements WHERE deleted_at IS NULL AND ${dateFilter("settled_at")}
			 GROUP BY customer_id`,
			bindings,
		),
	]);
	const summaries = new Map();
	const ensure = (customerId, name = "") => {
		const key = customerId || `name:${name}`;
		if (!summaries.has(key)) {
			summaries.set(key, {
				customerId,
				name: name || "Customer",
				net2d: 0,
				net3d: 0,
				settled: 0,
				lastActivityAt: null,
			});
		}
		return summaries.get(key);
	};
	for (const row of twoD.values || []) {
		const summary = ensure(row.customerId, row.name);
		summary.net2d = Number(row.net) || 0;
		summary.lastActivityAt = row.lastActivityAt || null;
	}
	for (const row of threeD.values || []) {
		const summary = ensure(row.customerId, row.name);
		summary.net3d = Number(row.net) || 0;
		if (row.lastActivityAt > (summary.lastActivityAt || "")) {
			summary.lastActivityAt = row.lastActivityAt;
		}
	}
	for (const row of paymentTotals.values || []) {
		const summary = ensure(row.customerId);
		summary.settled = Number(row.settled) || 0;
		if (row.lastActivityAt > (summary.lastActivityAt || "")) {
			summary.lastActivityAt = row.lastActivityAt;
		}
	}
	return buildAnalyticsResult(Array.from(summaries.values()));
}

function validateDraftKind(kind) {
	if (kind !== "2d" && kind !== "3d") {
		throw new TypeError('Draft kind must be "2d" or "3d"');
	}
}

function draftToRecord(record) {
	const payload =
		record.payload && typeof record.payload === "object" &&
		!Array.isArray(record.payload)
			? record.payload
			: JSON.parse(record.payload_json);
	return {
		...payload,
		id: record.id,
		kind: record.kind,
		updatedAt: record.updated_at || record.updatedAt,
	};
}

export async function getDrafts({ kind } = {}) {
	if (kind !== undefined) validateDraftKind(kind);

	if (!isNativeSQLiteAvailable()) {
		const records = readWeb(WEB_KEYS.DRAFTS, []);
		return (Array.isArray(records) ? records : [])
			.filter((record) => !kind || record.kind === kind)
			.map(draftToRecord)
			.sort((a, b) => (b.updatedAt || "").localeCompare(a.updatedAt || ""));
	}

	const db = await initLedgerDB();
	const result = kind
		? await db.query(
				"SELECT id, kind, payload_json, updated_at FROM drafts WHERE kind = ? ORDER BY updated_at DESC",
				[kind],
		  )
		: await db.query(
				"SELECT id, kind, payload_json, updated_at FROM drafts ORDER BY updated_at DESC",
		  );
	return (result.values || []).map(draftToRecord);
}

export async function upsertDraft(draft) {
	const kind = draft?.kind;
	validateDraftKind(kind);
	const id = String(draft.id || uuidv4());
	const payload = draft.payload ?? Object.fromEntries(
		Object.entries(draft).filter(
			([key]) => !["id", "kind", "updatedAt", "updated_at"].includes(key),
		),
	);
	if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
		throw new TypeError("Draft payload must be an object");
	}
	const updatedAt = nowISO();

	if (!isNativeSQLiteAvailable()) {
		const records = readWeb(WEB_KEYS.DRAFTS, []);
		const list = Array.isArray(records) ? records : [];
		const record = { id, kind, payload, updatedAt };
		const index = list.findIndex((item) => item.id === id);
		if (index >= 0) list[index] = record;
		else list.unshift(record);
		writeWeb(WEB_KEYS.DRAFTS, list);
		return draftToRecord(record);
	}

	const db = await initLedgerDB();
	await db.run(
		"INSERT OR REPLACE INTO drafts (id, kind, payload_json, updated_at) VALUES (?, ?, ?, ?)",
		[id, kind, JSON.stringify(payload), updatedAt],
	);
	return { ...payload, id, kind, updatedAt };
}

export async function deleteDraftById(id) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.DRAFTS, []);
		writeWeb(
			WEB_KEYS.DRAFTS,
			(Array.isArray(list) ? list : []).filter(
				(draft) => String(draft.id) !== String(id),
			),
		);
		return;
	}
	const db = await initLedgerDB();
	await db.run("DELETE FROM drafts WHERE id = ?", [String(id)]);
}

export async function clearDrafts({ kind } = {}) {
	if (kind !== undefined) validateDraftKind(kind);
	if (!isNativeSQLiteAvailable()) {
		const records = readWeb(WEB_KEYS.DRAFTS, []);
		const list = Array.isArray(records) ? records : [];
		writeWeb(
			WEB_KEYS.DRAFTS,
			kind ? list.filter((draft) => draft.kind !== kind) : [],
		);
		return;
	}
	const db = await initLedgerDB();
	if (kind) {
		await db.run("DELETE FROM drafts WHERE kind = ?", [kind]);
	} else {
		await db.run("DELETE FROM drafts");
	}
}

export async function publishDraft(draftId, finalPayload) {
	const draft = (await getDrafts()).find(
		(item) => String(item.id) === String(draftId),
	);
	if (!draft) {
		throw new Error("Draft not found. It may have already been removed.");
	}
	if (!finalPayload || typeof finalPayload !== "object") {
		throw new TypeError("A valid entry payload is required to publish a draft");
	}

	const publishedPayload = {
		...finalPayload,
		id: uuidv4(),
		createdAt: nowISO(),
		updatedAt: nowISO(),
		edited: false,
		editedAt: null,
		deletedAt: null,
	};
	const saved =
		draft.kind === "2d"
			? await upsertEntry(publishedPayload)
			: await upsert3dEntry(publishedPayload);
	await deleteDraftById(draft.id);
	return saved;
}

function mergeByUpdatedAt(
	existingList,
	incomingList,
	normalizeFn,
	incomingSyncVersion = null,
) {
	const map = new Map(existingList.map((item) => [item.id, item]));
	for (const raw of incomingList) {
		const next = normalizeFn(raw);
		const incomingSync = resolveIncomingSyncVersion(
			incomingSyncVersion,
			raw.syncVersion ?? raw.sync_version,
		);
		if (incomingSync !== null) {
			next.syncVersion = incomingSync;
		}
		const prev = map.get(next.id);
		if (!prev) {
			map.set(next.id, next);
			continue;
		}
		const prevSync = toNumericSyncVersion(prev.syncVersion);
		const nextSync = toNumericSyncVersion(next.syncVersion);
		const prevTime = Date.parse(prev.updatedAt || 0) || 0;
		const nextTime = Date.parse(next.updatedAt || 0) || 0;
		const nextDeleted = Boolean(next.deletedAt);
		const prevDeleted = Boolean(prev.deletedAt);
		const nextWins =
			prevSync !== null && nextSync !== null
				? nextSync > prevSync ||
					(nextSync === prevSync &&
						(nextTime > prevTime ||
							(nextTime === prevTime && nextDeleted && !prevDeleted)))
				: nextTime > prevTime ||
					(nextTime === prevTime && nextDeleted && !prevDeleted);
		if (nextWins) {
			map.set(next.id, next);
		}
	}
	return Array.from(map.values());
}

export async function restoreLedgerData({
	customers = [],
	entries = [],
	entries3d = [],
	settlements = [],
	purgeTombstones = [],
	hasCustomers = true,
	hasEntries = true,
	hasEntries3d = false,
	hasSettlements = false,
	mode = "replace",
	incomingSyncVersion = null,
	batchJobs = null,
	force = false,
}) {
	if (batchJobs) {
		return restoreLedgerDataBatchInternal({ jobs: batchJobs });
	}

	const safeCustomers = (Array.isArray(customers) ? customers : []).map(
		(customer) => ({
			...normalizeCustomer(customer),
			syncVersion: resolveRestoredSyncVersion(incomingSyncVersion, customer.syncVersion),
		}),
	);
	const safeEntries = (Array.isArray(entries) ? entries : []).map(
		(entry) => ({
			...normalizeEntry(entry),
			syncVersion: resolveRestoredSyncVersion(incomingSyncVersion, entry.syncVersion),
		}),
	);
	const safeEntries3d = (Array.isArray(entries3d) ? entries3d : []).map(
		(entry) => ({
			...normalize3dEntry(entry),
			syncVersion: resolveRestoredSyncVersion(incomingSyncVersion, entry.syncVersion),
		}),
	);
	const safeSettlements = (Array.isArray(settlements) ? settlements : []).map(
		(settlement) => ({
			...normalizeSettlement(settlement),
			syncVersion: resolveRestoredSyncVersion(
				incomingSyncVersion,
				settlement.syncVersion ?? settlement.sync_version,
			),
		}),
	);
	const safePurgeTombstones = (
		Array.isArray(purgeTombstones) ? purgeTombstones : []
	).map(normalizePurgeTombstone);
	const shouldApplyCustomers = Boolean(hasCustomers);
	const shouldApplyEntries = Boolean(hasEntries);
	const shouldApply3d = Boolean(hasEntries3d || entries3d.length > 0);
	const shouldApplySettlements = Boolean(hasSettlements || settlements.length > 0);

	if (!isNativeSQLiteAvailable()) {
		const stagedValues = {};
		if (shouldApplyCustomers) {
			if (mode === "replace") {
				stagedValues[WEB_KEYS.CUSTOMERS] = safeCustomers;
			} else if (force) {
				stagedValues[WEB_KEYS.CUSTOMERS] = safeCustomers;
			} else {
				const existingCust = readWeb(WEB_KEYS.CUSTOMERS, []).map(
					normalizeCustomer,
				);
				stagedValues[WEB_KEYS.CUSTOMERS] =
					mergeByUpdatedAt(
						existingCust,
						safeCustomers,
						normalizeCustomer,
						incomingSyncVersion,
					);
			}
		}

		if (shouldApplyEntries) {
			if (mode === "replace") {
				stagedValues[WEB_KEYS.ENTRIES] = safeEntries;
			} else if (force) {
				stagedValues[WEB_KEYS.ENTRIES] = safeEntries;
			} else {
				const existingEntries = readWeb(WEB_KEYS.ENTRIES, []).map(
					normalizeEntry,
				);
				stagedValues[WEB_KEYS.ENTRIES] =
					mergeByUpdatedAt(
						existingEntries,
						safeEntries,
						normalizeEntry,
						incomingSyncVersion,
					);
			}
		}

		if (shouldApply3d) {
			if (mode === "replace") {
				stagedValues[WEB_KEYS.ENTRIES_3D] = safeEntries3d;
			} else if (force) {
				stagedValues[WEB_KEYS.ENTRIES_3D] = safeEntries3d;
			} else {
				const existing3d = readWeb(WEB_KEYS.ENTRIES_3D, []).map(
					normalize3dEntry,
				);
				stagedValues[WEB_KEYS.ENTRIES_3D] =
					mergeByUpdatedAt(
						existing3d,
						safeEntries3d,
						normalize3dEntry,
						incomingSyncVersion,
					);
			}
		}

		if (shouldApplySettlements) {
			if (mode === "replace" || force) {
				stagedValues[WEB_KEYS.SETTLEMENTS] = safeSettlements;
			} else {
				stagedValues[WEB_KEYS.SETTLEMENTS] = mergeByUpdatedAt(
					readWeb(WEB_KEYS.SETTLEMENTS, []).map(normalizeSettlement),
					safeSettlements,
					normalizeSettlement,
					incomingSyncVersion,
				);
			}
		}

		stageWebSettlementCascade(stagedValues);
		applyWebPurgeTombstones(stagedValues, safePurgeTombstones);
		writeWebTransaction(stagedValues);

		return {
			customers: await getCustomers(),
			entries: await getEntries(),
			entries3d: await get3dEntries(),
			settlements: await getSettlements(),
		};
	}

	async function restoreLedgerDataBatchInternal({ jobs = [] } = {}) {
		if (!Array.isArray(jobs) || jobs.length === 0) {
			throw createLedgerDbError(
				"NATIVE_DB_RESTORE_FAILED",
				"restore",
				"At least one restore job is required",
			);
		}

		if (!isNativeSQLiteAvailable()) {
			let restored = null;
			for (const job of jobs) {
				restored = await restoreLedgerData(job);
			}
			return {
				...restored,
				allCustomers: await getCustomers({ includeDeleted: true }),
				allEntries: await getEntries({ includeDeleted: true }),
				allEntries3d: await get3dEntries({ includeDeleted: true }),
				allSettlements: await getSettlements({ includeDeleted: true }),
			};
		}

		const db = await initLedgerDB();
		try {
			await db.beginTransaction();
			const incomingPurgeTombstones = [];
			for (const job of jobs) {
				const {
					customers = [],
					entries = [],
					entries3d = [],
					settlements = [],
					purgeTombstones = [],
					hasCustomers = true,
					hasEntries = true,
					hasEntries3d = false,
					hasSettlements = false,
					mode = "replace",
					incomingSyncVersion = null,
					force = false,
				} = job || {};
				const safeCustomers = (Array.isArray(customers) ? customers : []).map(
					(customer) => ({
						...normalizeCustomer(customer),
						syncVersion:
							resolveRestoredSyncVersion(incomingSyncVersion, customer.syncVersion),
					}),
				);
				const safeEntries = (Array.isArray(entries) ? entries : []).map(
					(entry) => ({
						...normalizeEntry(entry),
						syncVersion:
							resolveRestoredSyncVersion(incomingSyncVersion, entry.syncVersion),
					}),
				);
				const safeEntries3d = (Array.isArray(entries3d) ? entries3d : []).map(
					(entry) => ({
						...normalize3dEntry(entry),
						syncVersion:
							resolveRestoredSyncVersion(incomingSyncVersion, entry.syncVersion),
					}),
				);
				const safeSettlements = (
					Array.isArray(settlements) ? settlements : []
				).map((settlement) => ({
					...normalizeSettlement(settlement),
					syncVersion: resolveRestoredSyncVersion(
						incomingSyncVersion,
						settlement.syncVersion ?? settlement.sync_version,
					),
				}));
				const safePurgeTombstones = (
					Array.isArray(purgeTombstones) ? purgeTombstones : []
				).map(normalizePurgeTombstone);
				incomingPurgeTombstones.push(...safePurgeTombstones);
				const shouldApplyCustomers = Boolean(hasCustomers);
				const shouldApplyEntries = Boolean(hasEntries);
				const shouldApply3d = Boolean(
					hasEntries3d || entries3d.length > 0,
				);
				const shouldApplySettlements = Boolean(
					hasSettlements || settlements.length > 0,
				);

				if (mode === "replace") {
					if (shouldApply3d) {
						await db.execute("DELETE FROM entries_3d;", false);
					}
					if (shouldApplyEntries) {
						await db.execute("DELETE FROM entries;", false);
					}
					if (shouldApplyCustomers) {
						await db.execute("DELETE FROM customers;", false);
					}
					if (shouldApplySettlements) {
						await db.execute("DELETE FROM settlements;", false);
					}
					if (shouldApplyCustomers && safeCustomers.length > 0) {
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO customers (
								id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							safeCustomers,
							customerToValues,
						);
					}
					if (shouldApplyEntries && safeEntries.length > 0) {
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO entries (
								id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
								morning, evening, morning_win, evening_win,
								game_x, commission, advance,
								edited, edited_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							safeEntries,
							entryToValues,
						);
					}
					if (shouldApply3d && safeEntries3d.length > 0) {
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO entries_3d (
								id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
								sale_3d, direct_win_3d, round_win_3d, commission_3d, game_x_3d, round_x_3d,
								edited, edited_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							safeEntries3d,
							entry3dToValues,
						);
					}
					if (shouldApplySettlements && safeSettlements.length > 0) {
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO settlements (
								id, customer_id, entry_id, amount, method, note, settled_at, updated_at, deleted_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							safeSettlements,
							settlementToValues,
						);
					}
				} else {
					if (shouldApplyCustomers && safeCustomers.length > 0) {
						const merged = force
							? safeCustomers
							: mergeByUpdatedAt(
									await getCustomers({ includeDeleted: true }),
									safeCustomers,
									normalizeCustomer,
									incomingSyncVersion,
							  );
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO customers (
								id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							merged,
							customerToValues,
						);
					}
					if (shouldApplyEntries && safeEntries.length > 0) {
						const merged = force
							? safeEntries
							: mergeByUpdatedAt(
									await getEntries({ includeDeleted: true }),
									safeEntries,
									normalizeEntry,
									incomingSyncVersion,
							  );
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO entries (
								id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
								morning, evening, morning_win, evening_win,
								game_x, commission, advance,
								edited, edited_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							merged,
							entryToValues,
						);
					}
					if (shouldApply3d && safeEntries3d.length > 0) {
						const merged = force
							? safeEntries3d
							: mergeByUpdatedAt(
									await get3dEntries({ includeDeleted: true }),
									safeEntries3d,
									normalize3dEntry,
									incomingSyncVersion,
							  );
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO entries_3d (
								id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
								sale_3d, direct_win_3d, round_win_3d, commission_3d, game_x_3d, round_x_3d,
								edited, edited_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							merged,
							entry3dToValues,
						);
					}
					if (shouldApplySettlements && safeSettlements.length > 0) {
						const merged = force
							? safeSettlements
							: mergeByUpdatedAt(
									await getSettlements({ includeDeleted: true }),
									safeSettlements,
									normalizeSettlement,
									incomingSyncVersion,
							  );
						await runChunkedSet(
							db,
							`INSERT OR REPLACE INTO settlements (
								id, customer_id, entry_id, amount, method, note, settled_at, updated_at, deleted_at, sync_version
							) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
							merged,
							settlementToValues,
						);
					}
				}
			}
			await softDeleteSettlementsForDeletedEntries(db);
			await applyNativePurgeTombstones(db, incomingPurgeTombstones);
			await db.commitTransaction();
		} catch (error) {
			try {
				await db.rollbackTransaction();
			} catch (rollbackError) {
				recordLedgerDiagnostic(
					"NATIVE_DB_RESTORE_ROLLBACK_FAILED",
					"restore",
					rollbackError,
				);
			}
			throw createLedgerDbError(
				"NATIVE_DB_RESTORE_FAILED",
				"restore",
				"Could not restore ledger backup",
				error,
			);
		}

		return {
			customers: await getCustomers(),
			entries: await getEntries(),
			entries3d: await get3dEntries(),
			allCustomers: await getCustomers({ includeDeleted: true }),
			allEntries: await getEntries({ includeDeleted: true }),
			allEntries3d: await get3dEntries({ includeDeleted: true }),
			allSettlements: await getSettlements({ includeDeleted: true }),
		};
	}

	const db = await initLedgerDB();

	try {
		await db.beginTransaction();
		if (mode === "replace") {
			if (shouldApply3d) {
				await db.execute("DELETE FROM entries_3d;", false);
			}
			if (shouldApplyEntries) {
				await db.execute("DELETE FROM entries;", false);
			}
			if (shouldApplyCustomers) {
				await db.execute("DELETE FROM customers;", false);
			}
			if (shouldApplySettlements) {
				await db.execute("DELETE FROM settlements;", false);
			}

			if (shouldApplyCustomers && safeCustomers.length > 0) {
				await runChunkedSet(
					db,
					`INSERT OR REPLACE INTO customers (
						id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at, sync_version
					) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					safeCustomers,
					customerToValues,
				);
			}

			if (shouldApplyEntries && safeEntries.length > 0) {
				await runChunkedSet(
					db,
					`INSERT OR REPLACE INTO entries (
						id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
						morning, evening, morning_win, evening_win,
						game_x, commission, advance,
						edited, edited_at, sync_version
					) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					safeEntries,
					entryToValues,
				);
			}

			if (shouldApply3d && safeEntries3d.length > 0) {
				await runChunkedSet(
					db,
					`INSERT OR REPLACE INTO entries_3d (
						id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
						sale_3d, direct_win_3d, round_win_3d, commission_3d, game_x_3d, round_x_3d,
						edited, edited_at, sync_version
					) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					safeEntries3d,
					entry3dToValues,
				);
			}
			if (shouldApplySettlements && safeSettlements.length > 0) {
				await runChunkedSet(
					db,
					`INSERT OR REPLACE INTO settlements (
						id, customer_id, entry_id, amount, method, note, settled_at, updated_at, deleted_at, sync_version
					) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					safeSettlements,
					settlementToValues,
				);
			}
		} else {
		if (shouldApplyCustomers && safeCustomers.length > 0) {
			const existing = await getCustomers({ includeDeleted: true });
			const merged = mergeByUpdatedAt(
				existing,
				safeCustomers,
				normalizeCustomer,
				incomingSyncVersion,
			);
			await runChunkedSet(
				db,
				`INSERT OR REPLACE INTO customers (
					id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at, sync_version
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				merged,
				customerToValues,
			);
		}

		if (shouldApplyEntries && safeEntries.length > 0) {
			const existing = await getEntries({ includeDeleted: true });
			const merged = mergeByUpdatedAt(
				existing,
				safeEntries,
				normalizeEntry,
				incomingSyncVersion,
			);
			await runChunkedSet(
				db,
				`INSERT OR REPLACE INTO entries (
					id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
					morning, evening, morning_win, evening_win,
					game_x, commission, advance,
					edited, edited_at, sync_version
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				merged,
				entryToValues,
			);
		}

		if (shouldApply3d && safeEntries3d.length > 0) {
			const existing = await get3dEntries({ includeDeleted: true });
			const merged = mergeByUpdatedAt(
				existing,
				safeEntries3d,
				normalize3dEntry,
				incomingSyncVersion,
			);
			await runChunkedSet(
				db,
				`INSERT OR REPLACE INTO entries_3d (
					id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
					sale_3d, direct_win_3d, round_win_3d, commission_3d, game_x_3d, round_x_3d,
					edited, edited_at, sync_version
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				merged,
				entry3dToValues,
			);
			}
			if (shouldApplySettlements && safeSettlements.length > 0) {
				const existing = await getSettlements({ includeDeleted: true });
				const merged = mergeByUpdatedAt(
					existing,
					safeSettlements,
					normalizeSettlement,
					incomingSyncVersion,
				);
				await runChunkedSet(
					db,
					`INSERT OR REPLACE INTO settlements (
						id, customer_id, entry_id, amount, method, note, settled_at, updated_at, deleted_at, sync_version
					) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
					merged,
					settlementToValues,
				);
			}
		}
		await softDeleteSettlementsForDeletedEntries(db);
		await applyNativePurgeTombstones(db, safePurgeTombstones);
		await db.commitTransaction();
	} catch (error) {
		try {
			await db.rollbackTransaction();
		} catch (rollbackError) {
			recordLedgerDiagnostic(
				"NATIVE_DB_RESTORE_ROLLBACK_FAILED",
				"restore",
				rollbackError,
			);
		}
		throw createLedgerDbError(
			"NATIVE_DB_RESTORE_FAILED",
			"restore",
			"Could not restore ledger backup",
			error,
		);
	}

	return {
		customers: await getCustomers(),
		entries: await getEntries(),
		entries3d: await get3dEntries(),
		settlements: await getSettlements(),
	};
}

export async function restoreLedgerDataBatch({ jobs = [] } = {}) {
	if (!Array.isArray(jobs) || jobs.length === 0) {
		throw createLedgerDbError(
			"NATIVE_DB_RESTORE_FAILED",
			"restore",
			"At least one restore job is required",
		);
	}
	return restoreLedgerData({ batchJobs: jobs });
}

export function loadPrefs() {
	const defaults = {
		theme: "dark",
		accent: "blue",
		font: DEFAULT_FONT_PRESET_KEY,
		entryEditLockDuration: DEFAULT_ENTRY_EDIT_LOCK_DURATION,
	};
	const prefs = readWeb(WEB_KEYS.SETTINGS, defaults);
	return {
		...defaults,
		...prefs,
		entryEditLockDuration: normalizeEntryEditLockDuration(
			prefs.entryEditLockDuration,
		),
	};
}

export function savePrefs(prefs) {
	const nextPrefs = { ...loadPrefs(), ...prefs };
	nextPrefs.entryEditLockDuration = normalizeEntryEditLockDuration(
		nextPrefs.entryEditLockDuration,
	);
	writeWeb(WEB_KEYS.SETTINGS, nextPrefs);
}
