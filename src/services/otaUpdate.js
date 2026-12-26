import { Capacitor } from "@capacitor/core";
import { Preferences } from "@capacitor/preferences";
import { CapacitorUpdater } from "@capgo/capacitor-updater";
import { httpRequest } from "./httpClient.js";
import { GITHUB_OWNER, GITHUB_REPO, getCurrentAppVersionInfo } from "../utils/appUpdate";
import { pauseLedgerDbWrites } from "../db/ledgerDb.js";

const RELEASES_URL = `https://github.com/${GITHUB_OWNER}/${GITHUB_REPO}/releases`;
const OTA_CHANNEL_TAG = "ota-channel-stable";
const MANIFEST_URL = `${RELEASES_URL}/download/${OTA_CHANNEL_TAG}/ota-manifest.json`;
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
	const core = match.slice(1, 4);
	const prerelease = match[4] ? match[4].split(".") : [];
	if (
		core.some((part) => part.length > 1 && part.startsWith("0")) ||
		prerelease.some(
			(part) =>
				/^\d+$/.test(part) &&
				part.length > 1 &&
				part.startsWith("0"),
		)
	) {
		throw new Error(`Invalid semantic version: ${value}`);
	}
	return {
		core,
		prerelease,
	};
}

function compareNumericIdentifiers(left, right) {
	if (left.length !== right.length) {
		return left.length > right.length ? 1 : -1;
	}
	if (left === right) return 0;
	return left > right ? 1 : -1;
}

function compareSemver(left, right) {
	const a = parseSemver(left);
	const b = parseSemver(right);
	for (let index = 0; index < 3; index += 1) {
		const coreComparison = compareNumericIdentifiers(
			a.core[index],
			b.core[index],
		);
		if (coreComparison !== 0) return coreComparison;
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
			return compareNumericIdentifiers(leftPart, rightPart);
		}
		if (leftNumeric !== rightNumeric) return leftNumeric ? -1 : 1;
		return leftPart > rightPart ? 1 : -1;
	}
	return 0;
}

function isNewerOtaVersion(candidate, currentState, nativeVersion) {
	const comparisonVersion =
		currentState.pendingVersion || currentState.currentVersion;
	const comparison = compareSemver(candidate, comparisonVersion);
	if (comparison > 0) return true;
	if (comparison === 0 || currentState.pendingVersion || currentState.isOtaActive) {
		return false;
	}

	const candidateSemver = parseSemver(candidate);
	const nativeSemver = parseSemver(nativeVersion);
	const sameCore = candidateSemver.core.every(
		(part, index) => part === nativeSemver.core[index],
	);

	// A same-baseline prerelease is an OTA hotfix to the built-in APK, not a downgrade.
	return (
		sameCore &&
		candidateSemver.prerelease.length > 0 &&
		nativeSemver.prerelease.length === 0
	);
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
			pendingVersion: currentState.pendingVersion,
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
				manifestVersion: manifest.version,
				apkReleaseUrl: RELEASES_URL,
				debug,
			};
		} else {
			if (
				!isNewerOtaVersion(
					manifest.version,
					currentState,
					appInfo.version,
				)
			) {
				result = {
					status: currentState.pendingVersion ? "update-pending" : "up-to-date",
					currentVersion: currentState.currentVersion,
					latestVersion: manifest.version,
					manifestVersion: manifest.version,
					pendingVersion: currentState.pendingVersion,
					debug,
				};
			} else {
				result = {
					status: "update-available",
					currentVersion: currentState.currentVersion,
					latestVersion: manifest.version,
					manifestVersion: manifest.version,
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

export async function applyOtaUpdate({ onProgress } = {}) {
	if (Capacitor.getPlatform() !== "android") {
		throw new Error("Web-bundle updates are only available on Android");
	}

	onProgress?.({ phase: "checking", percent: 0 });
	const [{ manifest }, appInfo, currentState] = await Promise.all([
		fetchManifest(),
		getCurrentAppVersionInfo(),
		getOtaStatus(),
	]);
	const nativeVersionCode = Number(appInfo.build) || 0;
	if (!nativeVersionCode) {
		throw new Error("Could not read the installed Android versionCode");
	}
	if (nativeVersionCode < manifest.minNativeVersionCode) {
		throw new Error(
			"This web-bundle update requires a newer APK. Install the latest app version first.",
		);
	}
	if (!isNewerOtaVersion(manifest.version, currentState, appInfo.version)) {
		throw new Error("The checked web-bundle update is no longer available");
	}

	onProgress?.({ phase: "downloading", percent: 0 });
	const listener = await CapacitorUpdater.addListener(
		"updaterEvent",
		(event) => {
			if (event?.type !== "download") return;
			const percent = Number(event.data?.percent);
			if (!Number.isFinite(percent)) return;
			onProgress?.({
				phase: "downloading",
				percent: Math.max(0, Math.min(100, percent)),
			});
		},
	);

	try {
		const bundle = await CapacitorUpdater.download({
			url: manifest.url,
			version: manifest.version,
			checksum: manifest.sha256,
		});
		if (!bundle?.id) {
			throw new Error("The downloaded web bundle has no activation ID");
		}

		onProgress?.({ phase: "waiting", percent: 100 });
		const releaseWrites = await pauseLedgerDbWrites();
		try {
			onProgress?.({ phase: "applying", percent: 100 });
			await CapacitorUpdater.set({ id: bundle.id });
			return {
				status: "applied",
				version: manifest.version,
			};
		} finally {
			releaseWrites();
		}
	} finally {
		await listener.remove();
	}
}

export async function resetOtaToBuiltin() {
	if (Capacitor.getPlatform() !== "android") {
		throw new Error("OTA reset is only available on Android");
	}
	const releaseWrites = await pauseLedgerDbWrites();
	try {
		await Promise.all([
			Preferences.remove({ key: APPLIED_OTA_KEY }),
			Preferences.remove({ key: PENDING_OTA_KEY }),
		]);
		await CapacitorUpdater.reset({ toLastSuccessful: false });
	} finally {
		releaseWrites();
	}
}

/** Confirm native bundle readiness without delaying app startup. */
export function notifyOtaAppReady() {
	if (!Capacitor.isNativePlatform()) return Promise.resolve(null);
	return CapacitorUpdater.notifyAppReady();
}
