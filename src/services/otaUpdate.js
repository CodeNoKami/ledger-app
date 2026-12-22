import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { httpRequest } from "./httpClient.js";
import { GITHUB_OWNER, GITHUB_REPO, getCurrentAppVersionInfo } from "../utils/appUpdate";

const RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const MANIFEST_URL = `${RELEASES_URL}/latest/download/ota-manifest.json`;
const MANIFEST_TIMEOUT_MS = 10000;
const MAX_MANIFEST_BYTES = 32768;
const APPLIED_OTA_KEY = "ledger_applied_ota_version";
const PENDING_OTA_KEY = "ledger_pending_ota";
const LAST_OTA_CHECK_KEY = "ledger_last_ota_check_at";
const RUNTIME_STARTED_AT = Date.now();

function parseSemver(value) {
	const match = String(value).trim().match(
		/^v?(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*))?(?:\+[0-9A-Za-z-]+(?:\.[0-9A-Za-z-]+)*)?$/,
	);
	if (!match) throw new Error(`Invalid semantic version: ${value}`);
	return {
		core: match.slice(1, 4).map(Number),
		prerelease: match[4] ? match[4].split(".") : [],
	};
}

function compareSemver(left, right) {
	const a = parseSemver(left);
	const b = parseSemver(right);
	for (let index = 0; index < 3; index += 1) {
		if (a.core[index] !== b.core[index]) {
			return a.core[index] > b.core[index] ? 1 : -1;
		}
	}
	if (!a.prerelease.length || !b.prerelease.length) {
		if (a.prerelease.length === b.prerelease.length) return 0;
		return a.prerelease.length ? -1 : 1;
	}
	const length = Math.max(a.prerelease.length, b.prerelease.length);
	for (let index = 0; index < length; index += 1) {
		const leftPart = a.prerelease[index];
		const rightPart = b.prerelease[index];
		if (leftPart === undefined || rightPart === undefined) {
			return leftPart === undefined ? -1 : 1;
		}
		if (leftPart === rightPart) continue;
		const leftNumeric = /^\d+$/.test(leftPart);
		const rightNumeric = /^\d+$/.test(rightPart);
		if (leftNumeric && rightNumeric) {
			return Number(leftPart) > Number(rightPart) ? 1 : -1;
		}
		if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
		return leftPart > rightPart ? 1 : -1;
	}
	return 0;
}

function validateManifest(value) {
	if (!value || typeof value !== "object" || Array.isArray(value)) {
		throw new Error("OTA manifest must be a JSON object");
	}
	parseSemver(value.version);
	const minNativeVersionCode = Number(value.minNativeVersionCode);
	if (!Number.isSafeInteger(minNativeVersionCode) || minNativeVersionCode < 1) {
		throw new Error("OTA manifest has an invalid minNativeVersionCode");
	}
	const url = new URL(String(value.url || ""));
	if (
		url.protocol !== "https:" ||
		url.hostname !== "github.com" ||
		!url.pathname.startsWith(`/${GITHUB_OWNER}/${GITHUB_REPO}/releases/download/`) ||
		!url.pathname.endsWith("/web-bundle.zip")
	) {
		throw new Error("OTA manifest contains an untrusted bundle URL");
	}
	const sha256 = String(value.sha256 || "");
	if (!/^[a-f\d]{64}$/i.test(sha256)) {
		throw new Error("OTA manifest has an invalid SHA-256 checksum");
	}
	return {
		version: String(value.version),
		minNativeVersionCode,
		url: url.toString(),
		sha256,
		notes: typeof value.notes === "string" ? value.notes.slice(0, 1000) : "",
	};
}

function describeRequestError(error) {
	if (!(error instanceof Error)) return String(error);
	const code = error.code ? ` [${error.code}]` : "";
	const details =
		error.data === undefined ? "" : `; details: ${JSON.stringify(error.data)}`;
	const cause = error.cause
		? `; cause: ${describeRequestError(error.cause)}`
		: "";
	return `${error.name}: ${error.message}${code}${details}${cause}`;
}

async function fetchManifest() {
	const requestUrl = `${MANIFEST_URL}?t=${Date.now()}`;
	let status = null;
	try {
		const response = await httpRequest(requestUrl, {
			cache: "no-store",
			timeout: MANIFEST_TIMEOUT_MS,
			responseType: "text",
		});
		status = response.status;
		if (status < 200 || status >= 300) {
			throw new Error(`Manifest request returned HTTP ${status}`);
		}
		const contentLength = Number(response.headers.get("content-length"));
		if (Number.isFinite(contentLength) && contentLength > MAX_MANIFEST_BYTES) {
			throw new Error("OTA manifest exceeds the maximum supported size");
		}
		const responseText = await response.text();
		if (responseText.length > MAX_MANIFEST_BYTES) {
			throw new Error("OTA manifest exceeds the maximum supported size");
		}
		let rawManifest;
		try {
			rawManifest = JSON.parse(responseText);
		} catch {
			throw new Error(`OTA manifest is not valid JSON: ${responseText.slice(0, 500)}`);
		}
		return { manifest: validateManifest(rawManifest), rawManifest };
	} catch (error) {
		throw new Error(
			`OTA manifest check failed for ${requestUrl} (HTTP status: ${status ?? "unavailable"}): ${describeRequestError(error)}`,
			{ cause: error },
		);
	}
}

async function readPendingOta() {
	const { value } = await Preferences.get({ key: PENDING_OTA_KEY });
	if (!value) return null;
	let pending;
	try {
		pending = JSON.parse(value);
	} catch {
		throw new Error("Saved pending OTA state is invalid");
	}
	if (
		!pending ||
		typeof pending.version !== "string" ||
		!Number.isFinite(pending.queuedAt)
	) {
		throw new Error("Saved pending OTA state is invalid");
	}
	parseSemver(pending.version);
	return pending;
}

export async function getOtaStatus() {
	if (Capacitor.getPlatform() !== "android") {
		return { supported: false, currentVersion: "", pendingVersion: "" };
	}

	const [appInfo, current, appliedPreference, pending, lastCheck] =
		await Promise.all([
			getCurrentAppVersionInfo(),
			CapacitorUpdater.current(),
			Preferences.get({ key: APPLIED_OTA_KEY }),
			readPendingOta(),
			Preferences.get({ key: LAST_OTA_CHECK_KEY }),
		]);
	const bundle = current?.bundle;
	const isOtaActive = Boolean(bundle?.id && bundle.id !== "builtin");
	const currentVersion =
		(isOtaActive && bundle.version) || appInfo.version || "unknown";
	let pendingVersion = pending?.version || "";
	let appliedOtaVersion = appliedPreference.value || "";

	if (pending && isOtaActive && bundle.version === pending.version) {
		await Preferences.set({ key: APPLIED_OTA_KEY, value: pending.version });
		await Preferences.remove({ key: PENDING_OTA_KEY });
		appliedOtaVersion = pending.version;
		pendingVersion = "";
	} else if (pending && pending.queuedAt < RUNTIME_STARTED_AT) {
		await Preferences.remove({ key: PENDING_OTA_KEY });
		pendingVersion = "";
	}

	if (isOtaActive) {
		if (appliedOtaVersion !== currentVersion) {
			await Preferences.set({ key: APPLIED_OTA_KEY, value: currentVersion });
			appliedOtaVersion = currentVersion;
		}
	} else if (appliedOtaVersion) {
		await Preferences.remove({ key: APPLIED_OTA_KEY });
		appliedOtaVersion = "";
	}

	return {
		supported: true,
		currentVersion,
		isOtaActive,
		appliedOtaVersion,
		pendingVersion,
		lastOtaCheckAt: lastCheck.value || "",
		nativeVersionCode: Number(appInfo.build) || 0,
	};
}

export async function checkForOtaUpdate() {
	if (Capacitor.getPlatform() !== "android") {
		return { status: "unsupported", apkReleaseUrl: RELEASES_URL };
	}

	const checkedAt = new Date().toISOString();
	let result;
	let checkError;
	try {
		const [{ manifest, rawManifest }, appInfo, currentState] =
			await Promise.all([
				fetchManifest(),
				getCurrentAppVersionInfo(),
				getOtaStatus(),
			]);
		const nativeVersionCode = Number(appInfo.build) || 0;
		const debug = {
			manifest: rawManifest,
			installedNativeVersionCode: nativeVersionCode,
			activeVersion: currentState.currentVersion,
		};

		if (!nativeVersionCode) {
			throw new Error("Could not read the installed Android versionCode");
		}
		if (nativeVersionCode < manifest.minNativeVersionCode) {
			result = {
				status: "requires-apk-update",
				requiresApkUpdate: true,
				currentVersion: currentState.currentVersion,
				latestVersion: manifest.version,
				apkReleaseUrl: RELEASES_URL,
				debug,
			};
		} else {
			const comparisonVersion =
				currentState.pendingVersion || currentState.currentVersion;
			const comparison = compareSemver(manifest.version, comparisonVersion);
			if (comparison <= 0) {
				result = {
					status: currentState.pendingVersion ? "update-pending" : "up-to-date",
					currentVersion: currentState.currentVersion,
					latestVersion: manifest.version,
					pendingVersion: currentState.pendingVersion,
					debug,
				};
			} else {
				const bundle = await CapacitorUpdater.download({
					url: manifest.url,
					version: manifest.version,
					checksum: manifest.sha256,
				});
				await Preferences.set({
					key: PENDING_OTA_KEY,
					value: JSON.stringify({
						version: manifest.version,
						queuedAt: Date.now(),
					}),
				});
				try {
					await CapacitorUpdater.next({ id: bundle.id });
				} catch (error) {
					try {
						await Preferences.remove({ key: PENDING_OTA_KEY });
					} catch (cleanupError) {
						throw new AggregateError(
							[error, cleanupError],
							"Could not queue OTA update or clear its pending state",
							{ cause: cleanupError },
						);
					}
					throw error;
				}
				result = {
					status: "update-queued",
					currentVersion: currentState.currentVersion,
					latestVersion: manifest.version,
					notes: manifest.notes,
					debug,
				};
			}
		}
	} catch (error) {
		checkError = error;
	}

	let persistenceError;
	try {
		await Preferences.set({ key: LAST_OTA_CHECK_KEY, value: checkedAt });
	} catch (error) {
		persistenceError = error;
	}
	if (checkError && persistenceError) {
		throw new AggregateError(
			[checkError, persistenceError],
			"OTA check failed and its timestamp could not be saved",
		);
	}
	if (checkError) throw checkError;
	if (persistenceError) throw persistenceError;
	return { ...result, lastOtaCheckAt: checkedAt };
}

export async function resetOtaToBuiltin() {
	if (Capacitor.getPlatform() !== "android") {
		throw new Error("OTA reset is only available on Android");
	}
	await Promise.all([
		Preferences.remove({ key: APPLIED_OTA_KEY }),
		Preferences.remove({ key: PENDING_OTA_KEY }),
	]);
	await CapacitorUpdater.reset({ toLastSuccessful: false });
}

/** Confirm native bundle readiness without delaying app startup. */
export function notifyOtaAppReady() {
	if (!Capacitor.isNativePlatform()) return Promise.resolve(null);
	return CapacitorUpdater.notifyAppReady();
}
