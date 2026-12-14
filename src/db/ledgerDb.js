import { Capacitor } from "@capacitor/core";
import { CapacitorSQLite, SQLiteConnection } from "@capacitor-community/sqlite";
import { v4 as uuidv4 } from "uuid";
import { getTodayISO } from "../utils/ledgerCalc";

const sqlite = new SQLiteConnection(CapacitorSQLite);
const DB_NAME = "ledger_app_db";
const DB_VERSION = 1;

const WEB_KEYS = {
	CUSTOMERS: "pure_ios_ledger_customers_v2",
	ENTRIES: "pure_ios_ledger_entries_v2",
	SETTINGS: "pure_ios_ledger_settings_v2",
};

export const DEFAULT_CUSTOMERS = [
	{
		id: uuidv4(),
		name: "Ko Min",
		gameX: 80,
		commission: 10,
		telegram: "@komin_80",
		phoneNo: "",
	},
	{
		id: uuidv4(),
		name: "Ma Aye",
		gameX: 85,
		commission: 12,
		telegram: "@maaye_85",
		phoneNo: "",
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
	return [
		{
			id: uuidv4(),
			customerId: first.id,
			customerName: first.name,
			telegram: first.telegram || "",
			phoneNo: first.phoneNo || "",
			originalDate: getTodayISO(),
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

async function ensureColumns(db) {
	const custInfo = await db.query("PRAGMA table_info(customers)");
	const custCols = new Set((custInfo.values || []).map((c) => c.name));
	if (!custCols.has("phone_no")) {
		await db.execute(
			"ALTER TABLE customers ADD COLUMN phone_no TEXT DEFAULT ''",
		);
	}

	const entryInfo = await db.query("PRAGMA table_info(entries)");
	const entryCols = new Set((entryInfo.values || []).map((c) => c.name));
	if (!entryCols.has("phone_no")) {
		await db.execute(
			"ALTER TABLE entries ADD COLUMN phone_no TEXT DEFAULT ''",
		);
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
      telegram TEXT DEFAULT '',
      phone_no TEXT DEFAULT ''
    );

    CREATE TABLE IF NOT EXISTS entries (
      id TEXT PRIMARY KEY NOT NULL,
      customer_id TEXT,
      customer_name TEXT NOT NULL,
      telegram TEXT DEFAULT '',
      phone_no TEXT DEFAULT '',
      original_date TEXT NOT NULL,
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
  `;

	await dbConn.execute(schema);
	await ensureColumns(dbConn);

	const countRes = await dbConn.query("SELECT COUNT(*) as cnt FROM customers");
	const count = countRes.values?.[0]?.cnt || 0;
	if (count === 0) {
		for (const c of DEFAULT_CUSTOMERS) {
			await upsertCustomer(c);
		}
	}

	return dbConn;
}

export async function getCustomers() {
	if (!isNativeSQLiteAvailable()) {
		return readWeb(WEB_KEYS.CUSTOMERS, DEFAULT_CUSTOMERS);
	}
	const db = await initLedgerDB();
	const res = await db.query("SELECT * FROM customers ORDER BY name ASC");
	return (res.values || []).map((row) => ({
		id: row.id,
		name: row.name,
		gameX: Number(row.game_x) || 0,
		commission: Number(row.commission) || 0,
		telegram: row.telegram || "",
		phoneNo: row.phone_no || "",
	}));
}

export async function upsertCustomer(customer) {
	const item = {
		id: customer.id || uuidv4(),
		name: customer.name,
		gameX: Number(customer.gameX) || 0,
		commission: Number(customer.commission) || 0,
		telegram: customer.telegram || "",
		phoneNo: customer.phoneNo || "",
	};

	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.CUSTOMERS, []);
		const idx = list.findIndex((c) => c.id === item.id);
		if (idx >= 0) list[idx] = item;
		else list.push(item);
		writeWeb(WEB_KEYS.CUSTOMERS, list);
		return item;
	}

	const db = await initLedgerDB();
	await db.run(
		`INSERT OR REPLACE INTO customers (id, name, game_x, commission, telegram, phone_no)
     VALUES (?, ?, ?, ?, ?, ?)`,
		[
			item.id,
			item.name,
			item.gameX,
			item.commission,
			item.telegram,
			item.phoneNo,
		],
	);
	return item;
}

export async function deleteCustomerById(id) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.CUSTOMERS, []).filter((c) => c.id !== id);
		writeWeb(WEB_KEYS.CUSTOMERS, list);
		return;
	}
	const db = await initLedgerDB();
	await db.run("DELETE FROM customers WHERE id = ?", [id]);
}

export async function deleteAllCustomers() {
	if (!isNativeSQLiteAvailable()) {
		writeWeb(WEB_KEYS.CUSTOMERS, []);
		return;
	}
	const db = await initLedgerDB();
	await db.execute("DELETE FROM customers;");
}

export async function getEntries() {
	if (!isNativeSQLiteAvailable()) {
		return readWeb(WEB_KEYS.ENTRIES, []);
	}
	const db = await initLedgerDB();
	const res = await db.query("SELECT * FROM entries ORDER BY rowid DESC");
	return (res.values || []).map((row) => ({
		id: row.id,
		customerId: row.customer_id || "",
		customerName: row.customer_name,
		telegram: row.telegram || "",
		phoneNo: row.phone_no || "",
		originalDate: row.original_date,
		morning: Number(row.morning) || 0,
		evening: Number(row.evening) || 0,
		morningWin: Number(row.morning_win) || 0,
		eveningWin: Number(row.evening_win) || 0,
		gameX: Number(row.game_x) || 0,
		commission: Number(row.commission) || 0,
		advance: Number(row.advance) || 0,
		edited: Boolean(row.edited),
		editedAt: row.edited_at || null,
	}));
}

export async function upsertEntry(entry) {
	const item = {
		...entry,
		id: entry.id || uuidv4(),
		telegram: entry.telegram || "",
		phoneNo: entry.phoneNo || "",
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

	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES, []);
		const idx = list.findIndex((e) => e.id === item.id);
		if (idx >= 0) list[idx] = item;
		else list.unshift(item);
		writeWeb(WEB_KEYS.ENTRIES, list);
		return item;
	}

	const db = await initLedgerDB();
	await db.run(
		`INSERT OR REPLACE INTO entries (
      id, customer_id, customer_name, telegram, phone_no, original_date,
      morning, evening, morning_win, evening_win,
      game_x, commission, advance, edited, edited_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
		[
			item.id,
			item.customerId || "",
			item.customerName,
			item.telegram,
			item.phoneNo,
			item.originalDate,
			item.morning,
			item.evening,
			item.morningWin,
			item.eveningWin,
			item.gameX,
			item.commission,
			item.advance,
			item.edited ? 1 : 0,
			item.editedAt,
		],
	);
	return item;
}

export async function deleteEntryById(id) {
	if (!isNativeSQLiteAvailable()) {
		const list = readWeb(WEB_KEYS.ENTRIES, []).filter((e) => e.id !== id);
		writeWeb(WEB_KEYS.ENTRIES, list);
		return;
	}
	const db = await initLedgerDB();
	await db.run("DELETE FROM entries WHERE id = ?", [id]);
}

export async function deleteAllEntries() {
	if (!isNativeSQLiteAvailable()) {
		writeWeb(WEB_KEYS.ENTRIES, []);
		return;
	}
	const db = await initLedgerDB();
	await db.execute("DELETE FROM entries;");
}

export async function restoreLedgerData({
	customers = [],
	entries = [],
	hasCustomers = true,
	hasEntries = true,
	mode = "replace",
}) {
	const safeCustomers = Array.isArray(customers) ? customers : [];
	const safeEntries = Array.isArray(entries) ? entries : [];
	const shouldApplyCustomers = Boolean(hasCustomers);
	const shouldApplyEntries = Boolean(hasEntries);

	if (!isNativeSQLiteAvailable()) {
		if (shouldApplyCustomers) {
			if (mode === "replace") {
				writeWeb(WEB_KEYS.CUSTOMERS, safeCustomers);
			} else {
				const existingCust = readWeb(WEB_KEYS.CUSTOMERS, []);
				const custMap = new Map(existingCust.map((c) => [c.id, c]));
				for (const c of safeCustomers) custMap.set(c.id, c);
				writeWeb(WEB_KEYS.CUSTOMERS, Array.from(custMap.values()));
			}
		}

		if (shouldApplyEntries) {
			if (mode === "replace") {
				writeWeb(WEB_KEYS.ENTRIES, safeEntries);
			} else {
				const existingEntries = readWeb(WEB_KEYS.ENTRIES, []);
				const entryMap = new Map(existingEntries.map((e) => [e.id, e]));
				for (const e of safeEntries) entryMap.set(e.id, e);
				writeWeb(WEB_KEYS.ENTRIES, Array.from(entryMap.values()));
			}
		}

		return {
			customers: await getCustomers(),
			entries: await getEntries(),
		};
	}

	const db = await initLedgerDB();

	if (mode === "replace") {
		if (shouldApplyEntries) {
			await db.execute("DELETE FROM entries;");
		}
		if (shouldApplyCustomers) {
			await db.execute("DELETE FROM customers;");
		}
	}

	if (shouldApplyCustomers) {
		for (const c of safeCustomers) {
			await upsertCustomer(c);
		}
	}

	if (shouldApplyEntries) {
		for (const e of safeEntries) {
			await upsertEntry(e);
		}
	}

	return {
		customers: await getCustomers(),
		entries: await getEntries(),
	};
}

export function loadPrefs() {
	return readWeb(WEB_KEYS.SETTINGS, { theme: "dark", accent: "blue" });
}

export function savePrefs(prefs) {
	writeWeb(WEB_KEYS.SETTINGS, prefs);
}
