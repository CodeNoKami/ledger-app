import { Capacitor } from "@capacitor/core";
import { CapacitorSQLite, SQLiteConnection } from "@capacitor-community/sqlite";
import { v4 as uuidv4 } from "uuid";
import { getTodayISO } from "../utils/ledgerCalc";

const sqlite = new SQLiteConnection(CapacitorSQLite);
const DB_NAME = "ledger_app_db";
const DB_VERSION = 3;
const BATCH_CHUNK_SIZE = 500;

const WEB_KEYS = {
	CUSTOMERS: "pure_ios_ledger_customers_v2",
	ENTRIES: "pure_ios_ledger_entries_v2",
	ENTRIES_3D: "pure_ios_ledger_entries_3d_v1",
	SETTINGS: "pure_ios_ledger_settings_v2",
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

function isNativeSQLiteAvailable() {
	return Capacitor.isNativePlatform();
}

function readWeb(key, fallback) {
	try {
		const raw = localStorage.getItem(key);
		return raw ? JSON.parse(raw) : fallback;
	} catch (error) {
		console.error(`Error reading from localStorage for key ${key}:`, error);
		return fallback;
	}
}

function writeWeb(key, val) {
	try {
		localStorage.setItem(key, JSON.stringify(val));
	} catch (error) {
		console.error(`Error writing to localStorage for key ${key}:`, error);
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
	]);

	await addMissingColumns(db, "entries", [
		{ name: "phone_no", ddl: "phone_no TEXT DEFAULT ''" },
		{ name: "created_at", ddl: "created_at TEXT DEFAULT ''" },
		{ name: "updated_at", ddl: "updated_at TEXT DEFAULT ''" },
		{ name: "deleted_at", ddl: "deleted_at TEXT" },
	]);

	await addMissingColumns(db, "entries_3d", [
		{ name: "phone_no", ddl: "phone_no TEXT DEFAULT ''" },
		{ name: "created_at", ddl: "created_at TEXT DEFAULT ''" },
		{ name: "updated_at", ddl: "updated_at TEXT DEFAULT ''" },
		{ name: "deleted_at", ddl: "deleted_at TEXT" },
		{ name: "sale_3d", ddl: "sale_3d REAL NOT NULL DEFAULT 0" },
		{ name: "direct_win_3d", ddl: "direct_win_3d REAL NOT NULL DEFAULT 0" },
		{ name: "round_win_3d", ddl: "round_win_3d REAL NOT NULL DEFAULT 0" },
		{ name: "commission_3d", ddl: "commission_3d REAL NOT NULL DEFAULT 0" },
		{ name: "game_x_3d", ddl: "game_x_3d REAL NOT NULL DEFAULT 0" },
		{ name: "round_x_3d", ddl: "round_x_3d REAL NOT NULL DEFAULT 0" },
		{ name: "edited", ddl: "edited INTEGER NOT NULL DEFAULT 0" },
		{ name: "edited_at", ddl: "edited_at TEXT" },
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
	`);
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
	};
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
		return null;
	}

	if (dbConn) return dbConn;

	const consistency = await sqlite.checkConnectionsConsistency();
	const isConn = (await sqlite.isConnection(DB_NAME, false)).result;

	if (consistency.result && isConn) {
		dbConn = await sqlite.retrieveConnection(DB_NAME, false);
	} else {
		dbConn = await sqlite.createConnection(
			DB_NAME,
			false,
			"no-encryption",
			DB_VERSION,
			false,
		);
	}

	await dbConn.open();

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
			deleted_at TEXT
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
			edited_at TEXT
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
			edited_at TEXT
		);
	`;

	await dbConn.execute(schema);
	await ensureColumnsAndIndexes(dbConn);

	const countRes = await dbConn.query("SELECT COUNT(*) as cnt FROM customers");
	const count = countRes.values?.[0]?.cnt || 0;
	if (count === 0) {
		await runChunkedSet(
			dbConn,
			`INSERT OR REPLACE INTO customers (
				id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at
			) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			DEFAULT_CUSTOMERS.map(normalizeCustomer),
			customerToValues,
		);
	}

	return dbConn;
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
	const res = await db.query(sql);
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
		}),
	);
}

export async function upsertCustomer(customer) {
	const item = normalizeCustomer({
		...customer,
		updatedAt: nowISO(),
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
			id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		customerToValues(item),
	);
	return item;
}

export async function deleteCustomerById(id, { hard = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.CUSTOMERS, []).map(normalizeCustomer);
		if (hard) {
			writeWeb(
				WEB_KEYS.CUSTOMERS,
				list.filter((c) => c.id !== id),
			);
			return;
		}
		const ts = nowISO();
		writeWeb(
			WEB_KEYS.CUSTOMERS,
			list.map((c) =>
				c.id === id ? { ...c, deletedAt: ts, updatedAt: ts } : c,
			),
		);
		return;
	}
	const db = await initLedgerDB();
	if (hard) {
		await db.run("DELETE FROM customers WHERE id = ?", [id]);
		return;
	}
	const ts = nowISO();
	await db.run(
		"UPDATE customers SET deleted_at = ?, updated_at = ? WHERE id = ?",
		[ts, ts, id],
	);
}

export async function deleteAllCustomers() {
	if (!isNativeSQLiteAvailable()) {
		writeWeb(WEB_KEYS.CUSTOMERS, []);
		return;
	}
	const db = await initLedgerDB();
	await db.execute("DELETE FROM customers;");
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
	const res = await db.query(sql);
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
			edited, edited_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		entryToValues(item),
	);
	return item;
}

export async function deleteEntryById(id, { hard = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES, []).map(normalizeEntry);
		if (hard) {
			writeWeb(
				WEB_KEYS.ENTRIES,
				list.filter((e) => e.id !== id),
			);
			return;
		}
		const ts = nowISO();
		writeWeb(
			WEB_KEYS.ENTRIES,
			list.map((e) =>
				e.id === id ? { ...e, deletedAt: ts, updatedAt: ts } : e,
			),
		);
		return;
	}
	const db = await initLedgerDB();
	if (hard) {
		await db.run("DELETE FROM entries WHERE id = ?", [id]);
		return;
	}
	const ts = nowISO();
	await db.run(
		"UPDATE entries SET deleted_at = ?, updated_at = ? WHERE id = ?",
		[ts, ts, id],
	);
}

export async function deleteAllEntries() {
	if (!isNativeSQLiteAvailable()) {
		writeWeb(WEB_KEYS.ENTRIES, []);
		return;
	}
	const db = await initLedgerDB();
	await db.execute("DELETE FROM entries;");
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
	const res = await db.query(sql);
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
			edited, edited_at
		) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		entry3dToValues(item),
	);
	return item;
}

export async function delete3dEntryById(id, { hard = false } = {}) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES_3D, []).map(normalize3dEntry);
		if (hard) {
			writeWeb(
				WEB_KEYS.ENTRIES_3D,
				list.filter((e) => e.id !== id),
			);
			return;
		}
		const ts = nowISO();
		writeWeb(
			WEB_KEYS.ENTRIES_3D,
			list.map((e) =>
				e.id === id ? { ...e, deletedAt: ts, updatedAt: ts } : e,
			),
		);
		return;
	}
	const db = await initLedgerDB();
	if (hard) {
		await db.run("DELETE FROM entries_3d WHERE id = ?", [id]);
		return;
	}
	const ts = nowISO();
	await db.run(
		"UPDATE entries_3d SET deleted_at = ?, updated_at = ? WHERE id = ?",
		[ts, ts, id],
	);
}

export async function deleteAll3dEntries() {
	if (!isNativeSQLiteAvailable()) {
		writeWeb(WEB_KEYS.ENTRIES_3D, []);
		return;
	}
	const db = await initLedgerDB();
	await db.execute("DELETE FROM entries_3d;");
}

function mergeByUpdatedAt(existingList, incomingList, normalizeFn) {
	const map = new Map(existingList.map((item) => [item.id, item]));
	for (const raw of incomingList) {
		const next = normalizeFn(raw);
		const prev = map.get(next.id);
		if (!prev) {
			map.set(next.id, next);
			continue;
		}
		const prevTime = Date.parse(prev.updatedAt || 0) || 0;
		const nextTime = Date.parse(next.updatedAt || 0) || 0;
		if (nextTime >= prevTime) {
			map.set(next.id, next);
		}
	}
	return Array.from(map.values());
}

export async function restoreLedgerData({
	customers = [],
	entries = [],
	entries3d = [],
	hasCustomers = true,
	hasEntries = true,
	hasEntries3d = false,
	mode = "replace",
}) {
	const safeCustomers = (Array.isArray(customers) ? customers : []).map(
		normalizeCustomer,
	);
	const safeEntries = (Array.isArray(entries) ? entries : []).map(
		normalizeEntry,
	);
	const safeEntries3d = (Array.isArray(entries3d) ? entries3d : []).map(
		normalize3dEntry,
	);
	const shouldApplyCustomers = Boolean(hasCustomers);
	const shouldApplyEntries = Boolean(hasEntries);
	const shouldApply3d = Boolean(hasEntries3d || entries3d.length > 0);

	if (!isNativeSQLiteAvailable()) {
		if (shouldApplyCustomers) {
			if (mode === "replace") {
				writeWeb(WEB_KEYS.CUSTOMERS, safeCustomers);
			} else {
				const existingCust = readWeb(WEB_KEYS.CUSTOMERS, []).map(
					normalizeCustomer,
				);
				writeWeb(
					WEB_KEYS.CUSTOMERS,
					mergeByUpdatedAt(existingCust, safeCustomers, normalizeCustomer),
				);
			}
		}

		if (shouldApplyEntries) {
			if (mode === "replace") {
				writeWeb(WEB_KEYS.ENTRIES, safeEntries);
			} else {
				const existingEntries = readWeb(WEB_KEYS.ENTRIES, []).map(
					normalizeEntry,
				);
				writeWeb(
					WEB_KEYS.ENTRIES,
					mergeByUpdatedAt(existingEntries, safeEntries, normalizeEntry),
				);
			}
		}

		if (shouldApply3d) {
			if (mode === "replace") {
				writeWeb(WEB_KEYS.ENTRIES_3D, safeEntries3d);
			} else {
				const existing3d = readWeb(WEB_KEYS.ENTRIES_3D, []).map(
					normalize3dEntry,
				);
				writeWeb(
					WEB_KEYS.ENTRIES_3D,
					mergeByUpdatedAt(existing3d, safeEntries3d, normalize3dEntry),
				);
			}
		}

		return {
			customers: await getCustomers(),
			entries: await getEntries(),
			entries3d: await get3dEntries(),
		};
	}

	const db = await initLedgerDB();

	if (mode === "replace") {
		if (shouldApply3d) {
			await db.execute("DELETE FROM entries_3d;");
		}
		if (shouldApplyEntries) {
			await db.execute("DELETE FROM entries;");
		}
		if (shouldApplyCustomers) {
			await db.execute("DELETE FROM customers;");
		}

		if (shouldApplyCustomers && safeCustomers.length > 0) {
			await runChunkedSet(
				db,
				`INSERT OR REPLACE INTO customers (
					id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
					edited, edited_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
					edited, edited_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				safeEntries3d,
				entry3dToValues,
			);
		}
	} else {
		if (shouldApplyCustomers && safeCustomers.length > 0) {
			const existing = await getCustomers({ includeDeleted: true });
			const merged = mergeByUpdatedAt(
				existing,
				safeCustomers,
				normalizeCustomer,
			);
			await runChunkedSet(
				db,
				`INSERT OR REPLACE INTO customers (
					id, name, game_x, commission, commission_3d, game_x_3d, round_x_3d, telegram, phone_no, updated_at, deleted_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				merged,
				customerToValues,
			);
		}

		if (shouldApplyEntries && safeEntries.length > 0) {
			const existing = await getEntries({ includeDeleted: true });
			const merged = mergeByUpdatedAt(existing, safeEntries, normalizeEntry);
			await runChunkedSet(
				db,
				`INSERT OR REPLACE INTO entries (
					id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
					morning, evening, morning_win, evening_win,
					game_x, commission, advance,
					edited, edited_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
			);
			await runChunkedSet(
				db,
				`INSERT OR REPLACE INTO entries_3d (
					id, customer_id, customer_name, telegram, phone_no, original_date, created_at, updated_at, deleted_at,
					sale_3d, direct_win_3d, round_win_3d, commission_3d, game_x_3d, round_x_3d,
					edited, edited_at
				) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
				merged,
				entry3dToValues,
			);
		}
	}

	return {
		customers: await getCustomers(),
		entries: await getEntries(),
		entries3d: await get3dEntries(),
	};
}

export function loadPrefs() {
	return readWeb(WEB_KEYS.SETTINGS, { theme: "dark", accent: "blue" });
}

export function savePrefs(prefs) {
	writeWeb(WEB_KEYS.SETTINGS, prefs);
}
