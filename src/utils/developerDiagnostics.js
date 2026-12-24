import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";

export const DEVELOPER_MODE_CHANGED_EVENT = "ledger-developer-mode-changed";
export const DIAGNOSTIC_CAPTURED_EVENT = "ledger-diagnostic-captured";
export const DIAGNOSTICS_UPDATED_EVENT = "ledger-diagnostics-updated";
export const DEV_OPS_UNLOCKED_CHANGED_EVENT =
	"ledger-dev-ops-unlocked-changed";
export const ERUDA_CONSOLE_CHANGED_EVENT = "ledger-eruda-console-changed";

const DEVELOPER_MODE_KEY = "ledger_developer_mode";
const DIAGNOSTICS_KEY = "ledger_diagnostic_history";
const DEV_OPS_UNLOCKED_KEY = "devOpsUnlocked";
const ERUDA_CONSOLE_KEY = "ledger_eruda_console";
const MAX_DIAGNOSTICS = 8;
const MAX_STACK_FRAMES = 12;
const MAX_HISTORY_CHARS = 32000;

const SAFE_ERROR_NAMES = new Set([
	"Error",
	"TypeError",
	"RangeError",
	"ReferenceError",
	"SyntaxError",
	"URIError",
	"EvalError",
	"DOMException",
	"DatabaseError",
]);

function readLocalDeveloperMode() {
	try {
		const value = localStorage.getItem(DEVELOPER_MODE_KEY);
		if (value === "true") return true;
		if (value === "false") return false;
	} catch {
		return null;
	}
	return null;
}

function readLocalBoolean(key) {
	try {
		const value = localStorage.getItem(key);
		if (value === "true") return true;
		if (value === "false") return false;
	} catch {
		return null;
	}
	return null;
}

function emit(name, detail) {
	if (typeof window !== "undefined") {
		window.dispatchEvent(new CustomEvent(name, { detail }));
	}
}

function readSafeStack(stack) {
	if (typeof stack !== "string") return [];
	return stack
		.slice(0, 20000)
		.split(/\r?\n/)
		.slice(1)
		.map((frame) => {
			const match = frame.match(/:(\d{1,8}):(\d{1,8})\)?\s*$/);
			if (!match) return null;
			return `at application frame (line ${match[1]}, column ${match[2]})`;
		})
		.filter(Boolean)
		.slice(0, MAX_STACK_FRAMES);
}

function safeIdentifier(value, pattern, fallback) {
	return typeof value === "string" && pattern.test(value)
		? value
		: fallback;
}

function normalizeDiagnostic(item) {
	if (!item || typeof item !== "object") return null;
	const stack = Array.isArray(item.stack)
		? item.stack
				.slice(0, MAX_STACK_FRAMES)
				.map((frame) => {
					if (typeof frame !== "string") return null;
					const match = frame.match(
						/^at application frame \(line (\d{1,8}), column (\d{1,8})\)$/,
					);
					return match
						? `at application frame (line ${match[1]}, column ${match[2]})`
						: null;
				})
				.filter(Boolean)
		: [];

	return {
		name: SAFE_ERROR_NAMES.has(item.name) ? item.name : "Error",
		message: "Details omitted to protect private data.",
		code: safeIdentifier(
			item.code,
			/^[A-Z][A-Z0-9_-]{0,63}$/,
			"APPLICATION_ERROR",
		),
		stage: safeIdentifier(
			item.stage,
			/^[a-z][a-z0-9_-]{0,47}$/,
			"runtime",
		),
		source:
			item.source === "db-recovery" ? "db-recovery" : "runtime",
		stack,
		platform:
			item.platform === "ios" ||
			item.platform === "android" ||
			item.platform === "web"
				? item.platform
				: "unknown",
		timestamp:
			typeof item.timestamp === "string" &&
			item.timestamp.length <= 30 &&
			/^\d{4}-\d{2}-\d{2}T[\d:.]+Z$/.test(item.timestamp)
				? item.timestamp
				: new Date().toISOString(),
	};
}

function readHistory() {
	try {
		const raw = localStorage.getItem(DIAGNOSTICS_KEY);
		if (!raw || raw.length > MAX_HISTORY_CHARS) return [];
		const parsed = JSON.parse(raw);
		return Array.isArray(parsed)
			? parsed
					.map(normalizeDiagnostic)
					.filter(Boolean)
					.slice(-MAX_DIAGNOSTICS)
			: [];
	} catch {
		return [];
	}
}

let developerMode = readLocalDeveloperMode() === true;
let history = readHistory();
let pendingDiagnostic = null;
let developerModeRevision = 0;
let devOpsUnlocked = readLocalBoolean(DEV_OPS_UNLOCKED_KEY) === true;
let devOpsRevision = 0;
let erudaConsole = readLocalBoolean(ERUDA_CONSOLE_KEY) === true;
let erudaConsoleRevision = 0;

export function getDeveloperMode() {
	return developerMode;
}

export function getDevOpsUnlocked() {
	return devOpsUnlocked;
}

export async function initializeDevOpsUnlocked() {
	const revision = devOpsRevision;
	let preferenceValue = null;
	try {
		const { value } = await Preferences.get({ key: DEV_OPS_UNLOCKED_KEY });
		if (value === "true") preferenceValue = true;
		if (value === "false") preferenceValue = false;
	} catch {
		// Local storage remains the web and plugin-failure fallback.
	}

	if (revision !== devOpsRevision) return devOpsUnlocked;
	const next = preferenceValue ?? readLocalBoolean(DEV_OPS_UNLOCKED_KEY) ?? false;
	const changed = devOpsUnlocked !== next;
	devOpsUnlocked = next;
	try {
		localStorage.setItem(DEV_OPS_UNLOCKED_KEY, String(next));
	} catch {
		// Preferences may still persist the setting on native platforms.
	}
	if (changed) {
		emit(DEV_OPS_UNLOCKED_CHANGED_EVENT, devOpsUnlocked);
	}
	return devOpsUnlocked;
}

export async function saveDevOpsUnlocked(enabled) {
	const next = Boolean(enabled);
	if (next) await saveDeveloperMode(true);

	const previous = devOpsUnlocked;
	devOpsRevision += 1;
	devOpsUnlocked = next;

	let persisted = false;
	try {
		localStorage.setItem(DEV_OPS_UNLOCKED_KEY, String(next));
		persisted = true;
	} catch {
		// Try Capacitor Preferences below.
	}
	emit(DEV_OPS_UNLOCKED_CHANGED_EVENT, devOpsUnlocked);
	emit(DEVELOPER_MODE_CHANGED_EVENT, developerMode);
	try {
		await Preferences.set({
			key: DEV_OPS_UNLOCKED_KEY,
			value: String(next),
		});
		persisted = true;
	} catch {
		// localStorage is the supported web and plugin-failure fallback.
	}

	if (!persisted) {
		devOpsUnlocked = previous;
		emit(DEV_OPS_UNLOCKED_CHANGED_EVENT, devOpsUnlocked);
		throw new Error("Could not save Dev Ops unlock");
	}

}

export function getErudaConsole() {
	return erudaConsole;
}

export async function initializeErudaConsole() {
	const revision = erudaConsoleRevision;
	let preferenceValue = null;
	try {
		const { value } = await Preferences.get({ key: ERUDA_CONSOLE_KEY });
		if (value === "true") preferenceValue = true;
		if (value === "false") preferenceValue = false;
	} catch {
		// Local storage remains the web and plugin-failure fallback.
	}

	if (revision !== erudaConsoleRevision) return erudaConsole;
	const next = preferenceValue ?? readLocalBoolean(ERUDA_CONSOLE_KEY) ?? false;
	const changed = erudaConsole !== next;
	erudaConsole = next;
	try {
		localStorage.setItem(ERUDA_CONSOLE_KEY, String(next));
	} catch {
		// Preferences may still persist the setting on native platforms.
	}
	if (changed) emit(ERUDA_CONSOLE_CHANGED_EVENT, erudaConsole);
	return erudaConsole;
}

export async function saveErudaConsole(enabled) {
	const previous = erudaConsole;
	const next = Boolean(enabled);
	erudaConsoleRevision += 1;
	erudaConsole = next;

	let persisted = false;
	try {
		localStorage.setItem(ERUDA_CONSOLE_KEY, String(next));
		persisted = true;
	} catch {
		// Try Capacitor Preferences below.
	}
	emit(ERUDA_CONSOLE_CHANGED_EVENT, erudaConsole);
	try {
		await Preferences.set({
			key: ERUDA_CONSOLE_KEY,
			value: String(next),
		});
		persisted = true;
	} catch {
		// localStorage is the supported web and plugin-failure fallback.
	}

	if (!persisted) {
		erudaConsole = previous;
		emit(ERUDA_CONSOLE_CHANGED_EVENT, erudaConsole);
		throw new Error("Could not save Eruda Console setting");
	}

}

export async function initializeDeveloperMode() {
	const revision = developerModeRevision;
	let preferenceValue = null;
	try {
		const { value } = await Preferences.get({ key: DEVELOPER_MODE_KEY });
		if (value === "true") preferenceValue = true;
		if (value === "false") preferenceValue = false;
	} catch {
		// Local storage remains the web and plugin-failure fallback.
	}

	if (revision !== developerModeRevision) return developerMode;
	const next =
		preferenceValue ?? readLocalDeveloperMode() ?? false;
	const changed = developerMode !== next;
	developerMode = next;
	try {
		localStorage.setItem(DEVELOPER_MODE_KEY, String(next));
	} catch {
		// Preferences may still persist the setting on native platforms.
	}
	if (changed) emit(DEVELOPER_MODE_CHANGED_EVENT, developerMode);
	return developerMode;
}

export async function saveDeveloperMode(enabled) {
	const previous = developerMode;
	const next = Boolean(enabled);
	developerModeRevision += 1;
	developerMode = next;
	emit(DEVELOPER_MODE_CHANGED_EVENT, developerMode);

	let persisted = false;
	try {
		localStorage.setItem(DEVELOPER_MODE_KEY, String(next));
		persisted = true;
	} catch {
		// Try Capacitor Preferences below.
	}
	try {
		await Preferences.set({
			key: DEVELOPER_MODE_KEY,
			value: String(next),
		});
		persisted = true;
	} catch {
		// localStorage is the supported web and plugin-failure fallback.
	}

	if (!persisted) {
		developerMode = previous;
		emit(DEVELOPER_MODE_CHANGED_EVENT, developerMode);
		throw new Error("Could not save Developer Mode");
	}
}

export function captureDiagnosticError(error, context = {}) {
	let name = "Error";
	let stack;
	try {
		if (error && typeof error === "object") {
			name = error.name;
			stack = error.stack;
		}
	} catch {
		// Keep only the safe defaults for unusual error-like objects.
	}

	const entry = normalizeDiagnostic({
		name,
		code: context.code,
		stage: context.stage,
		source: context.source,
		stack: readSafeStack(stack),
		platform: Capacitor.getPlatform(),
		timestamp: new Date().toISOString(),
	});

	history = [...history, entry].slice(-MAX_DIAGNOSTICS);
	try {
		localStorage.setItem(DIAGNOSTICS_KEY, JSON.stringify(history));
	} catch {
		// The bounded in-memory history remains available for this session.
	}
	pendingDiagnostic = entry;
	emit(DIAGNOSTICS_UPDATED_EVENT, getLatestDiagnostic());
	emit(DIAGNOSTIC_CAPTURED_EVENT, entry);
	return entry;
}

export function getLatestDiagnostic() {
	const storedHistory = readHistory();
	if (storedHistory.length) history = storedHistory;
	return history.length ? history[history.length - 1] : null;
}

export function clearDiagnosticHistory() {
	try {
		localStorage.removeItem(DIAGNOSTICS_KEY);
	} catch (error) {
		throw new Error("Could not clear the saved error log", {
			cause: error,
		});
	}

	history = [];
	pendingDiagnostic = null;
	emit(DIAGNOSTICS_UPDATED_EVENT, null);
}

export function consumePendingDiagnostic() {
	const entry = pendingDiagnostic;
	pendingDiagnostic = null;
	return entry;
}

export async function copyDiagnosticError(entry) {
	if (!entry) throw new Error("No error details are available to copy");
	const text = JSON.stringify(normalizeDiagnostic(entry), null, 2);

	try {
		if (!navigator.clipboard?.writeText) {
			throw new Error("Clipboard API is unavailable");
		}
		await navigator.clipboard.writeText(text);
		return;
	} catch (clipboardError) {
		const textarea = document.createElement("textarea");
		textarea.value = text;
		textarea.style.position = "fixed";
		textarea.style.opacity = "0";
		document.body.appendChild(textarea);
		textarea.select();
		let copied;
		try {
			copied = document.execCommand("copy");
		} finally {
			textarea.remove();
		}
		if (!copied) {
			throw new Error("Could not copy error details", {
				cause: clipboardError,
			});
		}
	}
}
