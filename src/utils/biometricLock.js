import { Capacitor } from "@capacitor/core";
import { BiometricAuth } from "@aparajita/capacitor-biometric-auth";

const BIOMETRIC_STORAGE_KEY = "ledger_biometric_enabled";
const BIOMETRIC_GRACE_STORAGE_KEY = "ledger_biometric_grace_ms";
const DEFAULT_BIOMETRIC_GRACE_MS = 10000;

export const BIOMETRIC_GRACE_OPTIONS = [
	{ value: 0, label: "Immediate" },
	{ value: 10000, label: "10s" },
	{ value: 30000, label: "30s" },
	{ value: 60000, label: "1m" },
	{ value: 300000, label: "5m" },
];

export function getBiometricSetting() {
	try {
		return localStorage.getItem(BIOMETRIC_STORAGE_KEY) === "true";
	} catch {
		return false;
	}
}

export function saveBiometricSetting(enabled) {
	try {
		localStorage.setItem(BIOMETRIC_STORAGE_KEY, String(Boolean(enabled)));
	} catch (error) {
		throw new Error("Could not save biometric setting", { cause: error });
	}
}

export function getBiometricGraceMs() {
	try {
		const raw = localStorage.getItem(BIOMETRIC_GRACE_STORAGE_KEY);
		if (raw === null) return DEFAULT_BIOMETRIC_GRACE_MS;
		const parsed = Number(raw);
		const isValid = BIOMETRIC_GRACE_OPTIONS.some(
			(opt) => opt.value === parsed,
		);
		return isValid ? parsed : DEFAULT_BIOMETRIC_GRACE_MS;
	} catch {
		return DEFAULT_BIOMETRIC_GRACE_MS;
	}
}

export function saveBiometricGraceMs(ms) {
	try {
		const numeric = Number(ms);
		const isValid = BIOMETRIC_GRACE_OPTIONS.some(
			(opt) => opt.value === numeric,
		);
		localStorage.setItem(
			BIOMETRIC_GRACE_STORAGE_KEY,
			String(isValid ? numeric : DEFAULT_BIOMETRIC_GRACE_MS),
		);
	} catch (error) {
		throw new Error("Could not save biometric lock delay", { cause: error });
	}
}

export async function isBiometricAvailable() {
	if (!Capacitor.isNativePlatform()) {
		return false;
	}
	try {
		const info = await BiometricAuth.checkBiometry();
		return Boolean(info?.isAvailable || info?.deviceIsSecure);
	} catch (error) {
		console.error("Biometric availability check failed:", error);
		return false;
	}
}

export async function promptBiometricUnlock({
	reason = "Unlock your personal ledger",
	title = "App Lock",
	subtitle = "Authenticate with biometrics or device PIN",
	negativeButtonText = "Cancel",
	allowDeviceCredential = true,
} = {}) {
	if (!Capacitor.isNativePlatform()) {
		return { unlocked: true, reason: "web" };
	}

	let info;
	try {
		info = await BiometricAuth.checkBiometry();
	} catch (error) {
		console.error("Biometric checkBiometry failed:", error);
		return {
			unlocked: false,
			reason: error?.code || error?.message || "check-failed",
		};
	}

	const canUseBiometry = Boolean(info?.isAvailable);
	const canUseCredential = Boolean(
		allowDeviceCredential && info?.deviceIsSecure,
	);

	if (!canUseBiometry && !canUseCredential) {
		return { unlocked: false, reason: "unavailable" };
	}

	try {
		await BiometricAuth.authenticate({
			reason,
			cancelTitle: negativeButtonText,
			androidTitle: title,
			androidSubtitle: subtitle,
			allowDeviceCredential: canUseCredential,
		});
		return { unlocked: true, reason: "authenticated" };
	} catch (error) {
		const code = String(error?.code || "").toLowerCase();
		const msg = String(error?.message || "").toLowerCase();
		console.warn("Biometric authentication did not complete:", {
			code,
			msg,
			error,
		});

		return {
			unlocked: false,
			reason: code || msg || "cancelled",
		};
	}
}
